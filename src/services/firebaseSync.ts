import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { db, auth, APP_DOMAIN, OperationType, handleFirestoreError } from '../lib/firebase';
import {
  ClassItem,
  Student,
  CheckingSession,
  CheckingStatus,
  UserProfile,
  DashboardStats,
  ReportSummary,
} from '../types';
import { localQueue, QueuedAction } from './localQueue';
import { getCurrentAcademicYear } from '../utils/academicYear';
import { getSessionTimestamp } from '../utils/dateFormat';

export const DEMO_USER_ID = 'synthetic-demo-teacher';
const FIRESTORE_QUERY_LIMIT = 500;

export type ReportRange = 'week' | 'month' | 'term' | 'all';

function getValidUserId(explicitUserId?: string): string {
  const uid = explicitUserId || auth.currentUser?.uid;
  if (!uid) {
    throw new Error('User is not authenticated. Please sign in to continue.');
  }
  return uid.trim();
}

function isDemoUser(uid: string): boolean {
  return uid === DEMO_USER_ID;
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

/**
 * Only treat genuine connectivity/transient transport errors as offline-queueable.
 * Permission denied, schema validation, and auth errors must surface immediately.
 */
function isTransientOfflineError(error: unknown): boolean {
  if (!isOnline()) return true;
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string };
  const code = (errObj.code || '').toLowerCase();
  const message = (errObj.message || '').toLowerCase();

  if (
    code.includes('permission-denied') ||
    code.includes('unauthenticated') ||
    code.includes('invalid-argument') ||
    code.includes('failed-precondition') ||
    message.includes('missing or insufficient permissions') ||
    message.includes('permission-denied')
  ) {
    return false;
  }

  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    message.includes('client is offline') ||
    message.includes('failed to fetch') ||
    message.includes('network')
  );
}

function generateSafeId(prefix: string): string {
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).substring(2, 8);
  return `${prefix}_${timestamp}_${randomStr}`;
}

function unwrapArray<T>(raw: unknown, wrappedKey: string): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>)[wrappedKey])) {
    return (raw as Record<string, unknown>)[wrappedKey] as T[];
  }
  return [];
}

function normalizeClass(c: ClassItem): ClassItem {
  const rate = c.checkedPercentage ?? c.completionRate ?? 0;
  return {
    ...c,
    section: c.section ?? '',
    status: c.status || 'active',
    studentCount: c.studentCount ?? 0,
    completionRate: rate,
    checkedPercentage: rate,
  };
}

function sortSessionsDesc(sessions: CheckingSession[]): CheckingSession[] {
  return [...sessions].sort((a, b) => getSessionTimestamp(b) - getSessionTimestamp(a));
}

function sortStudentsByRoll(students: Student[]): Student[] {
  return [...students].sort((a, b) =>
    (a.rollNumber || '').localeCompare(b.rollNumber || '', undefined, { numeric: true })
  );
}

function getDemoClasses(uid: string): ClassItem[] {
  const raw = localQueue.getCachedEntity<unknown>(`classes_${uid}`, uid);
  return unwrapArray<ClassItem>(raw, 'classes').map(normalizeClass);
}

function setDemoClasses(uid: string, classes: ClassItem[]): void {
  localQueue.setCachedEntity(`classes_${uid}`, classes.map(normalizeClass), uid);
}

function getDemoStudents(uid: string): Student[] {
  const raw = localQueue.getCachedEntity<unknown>(`students_all_${uid}`, uid);
  return sortStudentsByRoll(unwrapArray<Student>(raw, 'students'));
}

function setDemoStudents(uid: string, students: Student[]): void {
  localQueue.setCachedEntity(`students_all_${uid}`, sortStudentsByRoll(students), uid);
}

function getDemoSessions(uid: string): CheckingSession[] {
  const raw = localQueue.getCachedEntity<unknown>(`sessions_${uid}`, uid);
  return sortSessionsDesc(unwrapArray<CheckingSession>(raw, 'sessions'));
}

function setDemoSessions(uid: string, sessions: CheckingSession[]): void {
  localQueue.setCachedEntity(`sessions_${uid}`, sortSessionsDesc(sessions), uid);
}

function filterSessionsByRange(sessions: CheckingSession[], range: ReportRange): CheckingSession[] {
  if (range === 'all') return sessions;
  const now = Date.now();
  const days = range === 'week' ? 7 : range === 'month' ? 30 : 120;
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  return sessions.filter((s) => {
    const ts = getSessionTimestamp(s);
    return ts === 0 || ts >= cutoff;
  });
}

function buildReportSummary(
  classes: ClassItem[],
  students: Student[],
  allSessions: CheckingSession[],
  range: ReportRange
): ReportSummary {
  const sessions = filterSessionsByRange(allSessions, range);

  let complete = 0;
  let incomplete = 0;
  let notSubmitted = 0;
  let absent = 0;

  sessions.forEach((s) => {
    complete += s.completeCount || 0;
    incomplete += s.incompleteCount || 0;
    notSubmitted += s.notSubmittedCount || 0;
    absent += s.absentCount || 0;
  });

  const totalRecords = complete + incomplete + notSubmitted + absent;
  const overallCompletionRate = totalRecords > 0 ? Math.round((complete / totalRecords) * 100) : 0;

  const classPerformances = classes.map((c) => {
    const classSessions = sessions.filter((s) => s.classId === c.id);
    const classStudents = students.filter((s) => s.classId === c.id);
    let classComplete = 0;
    let classTotal = 0;
    classSessions.forEach((s) => {
      classComplete += s.completeCount || 0;
      classTotal += s.totalStudents || 0;
    });
    const rate =
      classTotal > 0
        ? Math.round((classComplete / classTotal) * 100)
        : range === 'all'
          ? c.completionRate || 0
          : 0;

    return {
      id: c.id,
      name: c.name,
      subject: c.subject,
      studentCount: classStudents.length || c.studentCount || 0,
      completionRate: rate,
      checksCount: classSessions.length,
    };
  });

  const assessedClasses = classPerformances.filter((c) => c.checksCount > 0 || c.completionRate > 0);
  const sorted = [...(assessedClasses.length > 0 ? assessedClasses : classPerformances)].sort(
    (a, b) => b.completionRate - a.completionRate
  );
  const topClass = sorted.length > 0 ? sorted[0].name : 'None';
  const needsFollowupClass = sorted.length > 1 ? sorted[sorted.length - 1].name : sorted.length === 1 && sorted[0].completionRate < 80 ? sorted[0].name : 'None';

  const classMap = new Map<string, string>();
  classes.forEach((c) => classMap.set(c.id, c.name));

  const attentionStudents = students
    .filter((s) => s.lastCheckingStatus === 'INCOMPLETE' || s.lastCheckingStatus === 'NOT_SUBMITTED')
    .slice(0, 8)
    .map((s) => ({
      id: s.id,
      name: s.name,
      rollNumber: s.rollNumber,
      className: classMap.get(s.classId) || 'Class',
      status: (s.lastCheckingStatus || 'INCOMPLETE') as CheckingStatus,
      reason: s.lastCheckingStatus === 'INCOMPLETE' ? 'Incomplete Notebook' : 'Not Submitted',
    }));

  const classPerformance = classPerformances.map((c) => ({
    className: c.name,
    percentage: c.completionRate,
    totalChecks: c.checksCount,
  }));

  return {
    overallCompletionRate,
    overallRate: overallCompletionRate,
    overallPercentage: overallCompletionRate,
    totalChecksCount: sessions.length,
    topClass,
    topPerformingClass: topClass,
    needsFollowup: needsFollowupClass,
    needsFollowupClass,
    totalRecords,
    statusBreakdown: {
      complete,
      incomplete,
      notSubmitted,
      absent,
    },
    classBreakdown: classPerformances,
    classPerformance,
    attentionStudents,
  };
}

/**
 * Recursively removes any `undefined` values from an object or array so that
 * it is safe to write to Firestore without triggering "Unsupported field value: undefined" errors.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as any;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as any;
  }
  if (typeof data === 'object' && !(data instanceof Date)) {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        cleaned[key] = sanitizeForFirestore(value);
      }
    }
    return cleaned as T;
  }
  return data;
}

export const firebaseSync = {
  domain: APP_DOMAIN,

  // -------------------------------------------------------------
  // OFFLINE QUEUE DRAIN HANDLER
  // -------------------------------------------------------------
  async processQueuedAction(action: QueuedAction): Promise<void> {
    const { type, payload, userId } = action;
    if (isDemoUser(userId)) return;

    switch (type) {
      case 'CREATE_CLASS': {
        const classRef = doc(db, 'classes', payload.id);
        await setDoc(classRef, sanitizeForFirestore(payload));
        break;
      }
      case 'UPDATE_CLASS': {
        const classRef = doc(db, 'classes', payload.id);
        await updateDoc(classRef, sanitizeForFirestore(payload.data));
        break;
      }
      case 'DELETE_CLASS': {
        await this.deleteClass(payload.id, userId);
        break;
      }
      case 'CREATE_STUDENT': {
        const studentRef = doc(db, 'students', payload.id);
        await setDoc(studentRef, sanitizeForFirestore(payload));
        break;
      }
      case 'UPDATE_STUDENT': {
        const studentRef = doc(db, 'students', payload.id);
        await updateDoc(studentRef, sanitizeForFirestore(payload.data));
        break;
      }
      case 'DELETE_STUDENT': {
        await this.deleteStudent(payload.id, userId);
        break;
      }
      case 'SAVE_CHECKING_SESSION': {
        const sessRef = doc(db, 'checkingSessions', payload.id);
        await setDoc(sessRef, sanitizeForFirestore(payload));

        if (Array.isArray(payload.records)) {
          const batch = writeBatch(db);
          for (const record of payload.records) {
            if (record.studentId) {
              const studentRef = doc(db, 'students', record.studentId);
              batch.update(
                studentRef,
                sanitizeForFirestore({
                  lastCheckingStatus: record.status,
                  lastCheckedDate: payload.date,
                  updatedAt: new Date().toISOString(),
                })
              );
            }
          }
          const classRef = doc(db, 'classes', payload.classId);
          batch.update(
            classRef,
            sanitizeForFirestore({
              completionRate: payload.percentage,
              checkedPercentage: payload.percentage,
              updatedAt: new Date().toISOString(),
            })
          );
          await batch.commit();
        }
        break;
      }
      case 'UPDATE_PROFILE': {
        const userRef = doc(db, 'users', userId);
        await setDoc(userRef, sanitizeForFirestore(payload), { merge: true });
        break;
      }
    }
  },

  // -------------------------------------------------------------
  // USER PROFILE
  // -------------------------------------------------------------
  async getUserProfile(userId?: string): Promise<UserProfile | null> {
    const uid = getValidUserId(userId);
    const cacheKey = `user_profile_${uid}`;

    if (isDemoUser(uid)) {
      return localQueue.getCachedEntity<UserProfile>(cacheKey, uid);
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<UserProfile>(cacheKey, uid);
        if (cached) return cached;
      }

      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        const schoolVal = data.school || data.schoolName || '';
        const profile: UserProfile = {
          ...data,
          school: schoolVal,
          schoolName: schoolVal,
          domain: APP_DOMAIN,
        };
        localQueue.setCachedEntity(cacheKey, profile, uid);
        return profile;
      }
      return null;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<UserProfile>(cacheKey, uid);
        if (cached) return cached;
      }
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  },

  async saveUserProfile(user: Partial<UserProfile> & { id?: string; email?: string; name?: string }) {
    const uid = getValidUserId(user.id);
    const email = (user.email || auth.currentUser?.email || 'teacher@school.com').trim().slice(0, 160);
    const name = ((user.name || auth.currentUser?.displayName || 'Teacher').trim() || 'Teacher').slice(0, 120);
    const schoolVal = (user.school ?? user.schoolName ?? '').trim().slice(0, 160);
    const avatarUrl = typeof user.avatarUrl === 'string' && user.avatarUrl.trim()
      ? user.avatarUrl.trim().slice(0, 2000)
      : undefined;

    const dataToSave: Record<string, any> = {
      id: uid,
      name,
      email,
      school: schoolVal,
      schoolName: schoolVal,
      ...(avatarUrl ? { avatarUrl } : {}),
      subjects: Array.isArray(user.subjects) ? user.subjects.slice(0, 30) : ['Science', 'Mathematics'],
      academicYear: (user.academicYear || getCurrentAcademicYear()).slice(0, 30),
      domain: APP_DOMAIN,
      createdAt: user.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sanitized = sanitizeForFirestore(dataToSave);

    if (isDemoUser(uid)) {
      const demoProfile = { ...sanitized, isDemoMode: true } as UserProfile;
      localQueue.setCachedEntity(`user_profile_${uid}`, demoProfile, uid);
      return demoProfile;
    }

    localQueue.setCachedEntity(`user_profile_${uid}`, sanitized, uid);

    if (!isOnline()) {
      localQueue.enqueue('UPDATE_PROFILE', sanitized, uid);
      return sanitized as UserProfile;
    }

    try {
      const userRef = doc(db, 'users', uid);
      await setDoc(userRef, sanitized, { merge: true });
      return sanitized as UserProfile;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('UPDATE_PROFILE', sanitized, uid);
        return sanitized as UserProfile;
      }
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  },

  // -------------------------------------------------------------
  // CLASSES
  // -------------------------------------------------------------
  async getClasses(userId?: string): Promise<{ classes: ClassItem[] }> {
    const uid = getValidUserId(userId);
    const cacheKey = `classes_${uid}`;

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      return { classes: getDemoClasses(uid) };
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<unknown>(cacheKey, uid);
        if (cached) return { classes: unwrapArray<ClassItem>(cached, 'classes').map(normalizeClass) };
      }

      const q = query(
        collection(db, 'classes'),
        where('userId', '==', uid),
        limit(FIRESTORE_QUERY_LIMIT)
      );
      const snap = await getDocs(q);
      const classes = snap.docs.map((d) => normalizeClass(d.data() as ClassItem));
      classes.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      localQueue.setCachedEntity(cacheKey, classes, uid);
      return { classes };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<unknown>(cacheKey, uid);
        if (cached) return { classes: unwrapArray<ClassItem>(cached, 'classes').map(normalizeClass) };
      }
      handleFirestoreError(error, OperationType.LIST, 'classes');
    }
  },

  async getClassById(
    classId: string,
    userId?: string
  ): Promise<{
    classItem: ClassItem;
    students: Student[];
    sessions: CheckingSession[];
  }> {
    const uid = getValidUserId(userId);
    const cacheKey = `class_detail_${classId}`;

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      const classItem = getDemoClasses(uid).find((c) => c.id === classId);
      if (!classItem) throw new Error(`Class with ID "${classId}" was not found.`);
      const students = getDemoStudents(uid).filter((s) => s.classId === classId);
      const sessions = getDemoSessions(uid).filter((s) => s.classId === classId);
      return { classItem: normalizeClass({ ...classItem, studentCount: students.length }), students, sessions };
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<{
          classItem: ClassItem;
          students: Student[];
          sessions: CheckingSession[];
        }>(cacheKey, uid);
        if (cached) return cached;
      }

      const classRef = doc(db, 'classes', classId);
      const snap = await getDoc(classRef);
      if (!snap.exists()) {
        throw new Error(`Class with ID "${classId}" was not found.`);
      }
      const classItem = normalizeClass(snap.data() as ClassItem);
      if (classItem.userId !== uid) {
        throw new Error('Access denied to this class.');
      }

      const [studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'students'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        ),
        getDocs(
          query(
            collection(db, 'checkingSessions'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        ),
      ]);

      const students = sortStudentsByRoll(studentsSnap.docs.map((d) => d.data() as Student));
      const sessions = sortSessionsDesc(sessionsSnap.docs.map((d) => d.data() as CheckingSession));

      const result = { classItem, students, sessions };
      localQueue.setCachedEntity(cacheKey, result, uid);
      return result;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<{
          classItem: ClassItem;
          students: Student[];
          sessions: CheckingSession[];
        }>(cacheKey, uid);
        if (cached) return cached;
      }
      handleFirestoreError(error, OperationType.GET, `classes/${classId}`);
    }
  },

  async createClass(
    data: {
      name: string;
      section?: string;
      subject: string;
      academicYear: string;
      description?: string;
      color?: string;
    },
    userId?: string
  ): Promise<{ classItem: ClassItem }> {
    const uid = getValidUserId(userId);
    const classId = generateSafeId('cls');
    const colors = ['#2563EB', '#059669', '#7C3AED', '#D97706', '#DB2777', '#0891B2'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    const now = new Date().toISOString();

    const newClass: ClassItem = {
      id: classId,
      userId: uid,
      name: data.name.trim(),
      section: (data.section || '').trim().toUpperCase(),
      subject: data.subject.trim(),
      academicYear: data.academicYear.trim() || getCurrentAcademicYear(),
      description: (data.description || '').trim(),
      color: data.color || randomColor,
      status: 'active',
      studentCount: 0,
      completionRate: 0,
      checkedPercentage: 0,
      createdAt: now,
      updatedAt: now,
    };

    const sanitizedClass = sanitizeForFirestore(newClass);

    if (isDemoUser(uid)) {
      const currentClasses = getDemoClasses(uid);
      setDemoClasses(uid, [sanitizedClass, ...currentClasses]);
      return { classItem: sanitizedClass };
    }

    const currentClasses = unwrapArray<ClassItem>(
      localQueue.getCachedEntity<unknown>(`classes_${uid}`, uid),
      'classes'
    );
    localQueue.setCachedEntity(`classes_${uid}`, [sanitizedClass, ...currentClasses], uid);

    if (!isOnline()) {
      localQueue.enqueue('CREATE_CLASS', sanitizedClass, uid);
      return { classItem: sanitizedClass };
    }

    try {
      const classRef = doc(db, 'classes', classId);
      await setDoc(classRef, sanitizedClass);
      return { classItem: sanitizedClass };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('CREATE_CLASS', sanitizedClass, uid);
        return { classItem: sanitizedClass };
      }
      handleFirestoreError(error, OperationType.CREATE, `classes/${classId}`);
    }
  },

  async updateClass(
    classId: string,
    data: Partial<ClassItem>,
    userId?: string
  ): Promise<{ classItem: ClassItem }> {
    const uid = getValidUserId(userId);
    const updatePayload = sanitizeForFirestore({
      ...data,
      updatedAt: new Date().toISOString(),
    });

    if (isDemoUser(uid)) {
      const classes = getDemoClasses(uid);
      let updatedClass: ClassItem | null = null;
      const next = classes.map((c) => {
        if (c.id === classId) {
          updatedClass = normalizeClass({ ...c, ...updatePayload });
          return updatedClass;
        }
        return c;
      });
      if (!updatedClass) throw new Error(`Class with ID "${classId}" was not found.`);
      setDemoClasses(uid, next);
      return { classItem: updatedClass };
    }

    if (!isOnline()) {
      localQueue.enqueue('UPDATE_CLASS', { id: classId, data: updatePayload }, uid);
      return { classItem: { id: classId, userId: uid, ...updatePayload } as ClassItem };
    }

    try {
      const classRef = doc(db, 'classes', classId);
      await updateDoc(classRef, updatePayload);
      const snap = await getDoc(classRef);
      return { classItem: normalizeClass(snap.data() as ClassItem) };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('UPDATE_CLASS', { id: classId, data: updatePayload }, uid);
        return { classItem: { id: classId, userId: uid, ...updatePayload } as ClassItem };
      }
      handleFirestoreError(error, OperationType.UPDATE, `classes/${classId}`);
    }
  },

  async deleteClass(classId: string, userId?: string): Promise<{ message: string }> {
    const uid = getValidUserId(userId);

    if (isDemoUser(uid)) {
      setDemoClasses(
        uid,
        getDemoClasses(uid).filter((c) => c.id !== classId)
      );
      setDemoStudents(
        uid,
        getDemoStudents(uid).filter((s) => s.classId !== classId)
      );
      setDemoSessions(
        uid,
        getDemoSessions(uid).filter((s) => s.classId !== classId)
      );
      return { message: 'Class and associated data deleted successfully' };
    }

    const cachedClasses = unwrapArray<ClassItem>(
      localQueue.getCachedEntity<unknown>(`classes_${uid}`, uid),
      'classes'
    );
    localQueue.setCachedEntity(
      `classes_${uid}`,
      cachedClasses.filter((c) => c.id !== classId),
      uid
    );

    if (!isOnline()) {
      localQueue.enqueue('DELETE_CLASS', { id: classId }, uid);
      return { message: 'Class scheduled for deletion when online.' };
    }

    try {
      const batch = writeBatch(db);
      const classRef = doc(db, 'classes', classId);
      batch.delete(classRef);

      const [studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'students'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        ),
        getDocs(
          query(
            collection(db, 'checkingSessions'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        ),
      ]);

      studentsSnap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
      sessionsSnap.docs.forEach((docSnap) => batch.delete(docSnap.ref));

      await batch.commit();
      return { message: 'Class and associated data deleted successfully' };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('DELETE_CLASS', { id: classId }, uid);
        return { message: 'Class deleted locally and will sync when online' };
      }
      handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
    }
  },

  // -------------------------------------------------------------
  // STUDENTS
  // -------------------------------------------------------------
  async getStudents(classId?: string, userId?: string): Promise<{ students: Student[] }> {
    const uid = getValidUserId(userId);
    const cacheKey = `students_${uid}_${classId || 'all'}`;

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      const allStudents = getDemoStudents(uid);
      const filtered = classId ? allStudents.filter((s) => s.classId === classId) : allStudents;
      return { students: filtered };
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<unknown>(cacheKey, uid);
        if (cached) return { students: sortStudentsByRoll(unwrapArray<Student>(cached, 'students')) };
      }

      const q = classId
        ? query(
            collection(db, 'students'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        : query(
            collection(db, 'students'),
            where('userId', '==', uid),
            limit(FIRESTORE_QUERY_LIMIT)
          );
      const snap = await getDocs(q);
      const students = sortStudentsByRoll(snap.docs.map((d) => d.data() as Student));
      localQueue.setCachedEntity(cacheKey, students, uid);
      return { students };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<unknown>(cacheKey, uid);
        if (cached) return { students: sortStudentsByRoll(unwrapArray<Student>(cached, 'students')) };
      }
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
  },

  async getStudentById(
    studentId: string,
    userId?: string
  ): Promise<{
    student: Student;
    classItem?: ClassItem;
    history: Array<{
      sessionId: string;
      date: string;
      title: string;
      subject: string;
      status: string;
      remarks?: string;
    }>;
    stats: {
      totalChecks: number;
      complete: number;
      incomplete: number;
      notSubmitted: number;
      absent: number;
    };
  }> {
    const uid = getValidUserId(userId);
    const cacheKey = `student_profile_${studentId}`;

    const computeStudentProfile = (
      student: Student,
      classItem: ClassItem | undefined,
      sessions: CheckingSession[]
    ) => {
      const history: Array<{
        sessionId: string;
        date: string;
        createdAt: string;
        title: string;
        subject: string;
        status: string;
        remarks?: string;
      }> = [];

      let complete = 0;
      let incomplete = 0;
      let notSubmitted = 0;
      let absent = 0;

      sortSessionsDesc(sessions).forEach((s) => {
        const record = s.records?.find(
          (r: any) =>
            (r.studentId && r.studentId === student.id) ||
            (r.rollNumber && r.rollNumber === student.rollNumber && r.studentName?.toLowerCase() === student.name.toLowerCase()) ||
            r.studentName?.toLowerCase() === student.name.toLowerCase()
        );
        if (record) {
          history.push({
            sessionId: s.id,
            date: s.date,
            createdAt: s.createdAt,
            title: s.title || `${s.subject || 'Notebook'} Check`,
            subject: s.subject || classItem?.subject || 'Science',
            status: record.status,
            remarks: record.remarks || record.notes || '',
          });

          if (record.status === 'COMPLETE') complete++;
          else if (record.status === 'INCOMPLETE') incomplete++;
          else if (record.status === 'NOT_SUBMITTED') notSubmitted++;
          else if (record.status === 'ABSENT') absent++;
        }
      });

      return {
        student,
        classItem,
        history: history.map(({ createdAt: _createdAt, ...rest }) => rest),
        stats: {
          totalChecks: history.length,
          complete,
          incomplete,
          notSubmitted,
          absent,
        },
      };
    };

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      const student = getDemoStudents(uid).find((s) => s.id === studentId);
      if (!student) throw new Error(`Student with ID "${studentId}" was not found.`);
      const classItem = getDemoClasses(uid).find((c) => c.id === student.classId);
      const sessions = getDemoSessions(uid).filter((s) => s.classId === student.classId);
      return computeStudentProfile(student, classItem, sessions);
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<any>(cacheKey, uid);
        if (cached) return cached;
      }

      const studentRef = doc(db, 'students', studentId);
      const snap = await getDoc(studentRef);
      if (!snap.exists()) {
        throw new Error(`Student with ID "${studentId}" was not found.`);
      }
      const student = snap.data() as Student;
      if (student.userId !== uid) {
        throw new Error('Access denied to this student.');
      }

      let classItem: ClassItem | undefined;
      try {
        const classRef = doc(db, 'classes', student.classId);
        const classSnap = await getDoc(classRef);
        if (classSnap.exists()) {
          classItem = normalizeClass(classSnap.data() as ClassItem);
        }
      } catch {
        // Non-fatal
      }

      const sessionsQuery = query(
        collection(db, 'checkingSessions'),
        where('userId', '==', uid),
        where('classId', '==', student.classId),
        limit(FIRESTORE_QUERY_LIMIT)
      );
      const sessionsSnap = await getDocs(sessionsQuery);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);

      const result = computeStudentProfile(student, classItem, sessions);
      localQueue.setCachedEntity(cacheKey, result, uid);
      return result;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<any>(cacheKey, uid);
        if (cached) return cached;
      }
      handleFirestoreError(error, OperationType.GET, `students/${studentId}`);
    }
  },

  async createStudent(
    data: {
      name: string;
      rollNumber: string;
      classId: string;
      notes?: string;
    },
    userId?: string
  ): Promise<{ student: Student }> {
    const uid = getValidUserId(userId);
    const studentId = generateSafeId('std');
    const cleanNotes = (data.notes || '').trim();
    const now = new Date().toISOString();

    const newStudentData: Record<string, any> = {
      id: studentId,
      userId: uid,
      classId: data.classId,
      name: data.name.trim(),
      rollNumber: data.rollNumber.trim(),
      notes: cleanNotes,
      createdAt: now,
      updatedAt: now,
    };

    const sanitizedStudent = sanitizeForFirestore(newStudentData) as Student;

    if (isDemoUser(uid)) {
      const nextStudents = [...getDemoStudents(uid), sanitizedStudent];
      setDemoStudents(uid, nextStudents);
      const classStudentCount = nextStudents.filter((s) => s.classId === data.classId).length;
      setDemoClasses(
        uid,
        getDemoClasses(uid).map((c) =>
          c.id === data.classId ? { ...c, studentCount: classStudentCount, updatedAt: now } : c
        )
      );
      return { student: sanitizedStudent };
    }

    if (!isOnline()) {
      localQueue.enqueue('CREATE_STUDENT', sanitizedStudent, uid);
      return { student: sanitizedStudent };
    }

    try {
      const studentRef = doc(db, 'students', studentId);
      await setDoc(studentRef, sanitizedStudent);

      try {
        const classRef = doc(db, 'classes', data.classId);
        const classSnap = await getDoc(classRef);
        if (classSnap.exists()) {
          const currentCount = (classSnap.data() as ClassItem).studentCount || 0;
          await updateDoc(classRef, {
            studentCount: currentCount + 1,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (countErr) {
        console.warn('Class count sync non-fatal warning:', countErr);
      }

      return { student: sanitizedStudent };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('CREATE_STUDENT', sanitizedStudent, uid);
        return { student: sanitizedStudent };
      }
      handleFirestoreError(error, OperationType.CREATE, `students/${studentId}`);
    }
  },

  async createBulkStudents(
    classId: string,
    students: Array<{ name: string; rollNumber?: string; notes?: string }>,
    userId?: string
  ): Promise<{ count: number; students: Student[] }> {
    const uid = getValidUserId(userId);
    const now = new Date().toISOString();
    const createdStudents: Student[] = [];

    students.forEach((s, idx) => {
      if (!s.name || !s.name.trim()) return;
      const studentId = generateSafeId('std');
      const roll =
        s.rollNumber && s.rollNumber.trim()
          ? s.rollNumber.trim()
          : String(idx + 1).padStart(2, '0');
      const student: Student = {
        id: studentId,
        userId: uid,
        classId,
        name: s.name.trim(),
        rollNumber: roll,
        notes: (s.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };
      createdStudents.push(sanitizeForFirestore(student));
    });

    if (isDemoUser(uid)) {
      const nextStudents = [...getDemoStudents(uid), ...createdStudents];
      setDemoStudents(uid, nextStudents);
      const classCount = nextStudents.filter((s) => s.classId === classId).length;
      setDemoClasses(
        uid,
        getDemoClasses(uid).map((c) =>
          c.id === classId ? { ...c, studentCount: classCount, updatedAt: now } : c
        )
      );
      return { count: createdStudents.length, students: createdStudents };
    }

    const batch = writeBatch(db);
    createdStudents.forEach((student) => {
      const studentRef = doc(db, 'students', student.id);
      batch.set(studentRef, student);
    });

    try {
      await batch.commit();

      try {
        const classRef = doc(db, 'classes', classId);
        const studentsSnap = await getDocs(
          query(
            collection(db, 'students'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        );
        await updateDoc(classRef, {
          studentCount: studentsSnap.size,
          updatedAt: new Date().toISOString(),
        });
      } catch (countErr) {
        console.warn('Bulk student class count sync non-fatal:', countErr);
      }

      return { count: createdStudents.length, students: createdStudents };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'students');
    }
  },

  async updateStudent(
    studentId: string,
    data: Partial<Student>,
    userId?: string
  ): Promise<{ student: Student }> {
    const uid = getValidUserId(userId);
    const payload = sanitizeForFirestore({
      ...data,
      updatedAt: new Date().toISOString(),
    });

    if (isDemoUser(uid)) {
      let updatedStudent: Student | null = null;
      const next = getDemoStudents(uid).map((s) => {
        if (s.id === studentId) {
          updatedStudent = { ...s, ...payload };
          return updatedStudent;
        }
        return s;
      });
      if (!updatedStudent) throw new Error(`Student with ID "${studentId}" was not found.`);
      setDemoStudents(uid, next);
      return { student: updatedStudent };
    }

    if (!isOnline()) {
      localQueue.enqueue('UPDATE_STUDENT', { id: studentId, data: payload }, uid);
      return { student: { id: studentId, userId: uid, ...payload } as Student };
    }

    try {
      const studentRef = doc(db, 'students', studentId);
      await updateDoc(studentRef, payload);
      const snap = await getDoc(studentRef);
      return { student: snap.data() as Student };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('UPDATE_STUDENT', { id: studentId, data: payload }, uid);
        return { student: { id: studentId, userId: uid, ...payload } as Student };
      }
      handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
    }
  },

  async deleteStudent(studentId: string, userId?: string): Promise<{ message: string }> {
    const uid = getValidUserId(userId);

    if (isDemoUser(uid)) {
      const current = getDemoStudents(uid);
      const target = current.find((s) => s.id === studentId);
      const next = current.filter((s) => s.id !== studentId);
      setDemoStudents(uid, next);
      if (target) {
        const classCount = next.filter((s) => s.classId === target.classId).length;
        setDemoClasses(
          uid,
          getDemoClasses(uid).map((c) =>
            c.id === target.classId
              ? { ...c, studentCount: classCount, updatedAt: new Date().toISOString() }
              : c
          )
        );
      }
      return { message: 'Student deleted successfully' };
    }

    if (!isOnline()) {
      localQueue.enqueue('DELETE_STUDENT', { id: studentId }, uid);
      return { message: 'Student scheduled for deletion when online.' };
    }

    try {
      const studentRef = doc(db, 'students', studentId);
      const snap = await getDoc(studentRef);
      let classId: string | null = null;
      if (snap.exists()) {
        classId = (snap.data() as Student).classId;
      }
      await deleteDoc(studentRef);

      if (classId) {
        try {
          const classRef = doc(db, 'classes', classId);
          const studentsSnap = await getDocs(
            query(
              collection(db, 'students'),
              where('userId', '==', uid),
              where('classId', '==', classId),
              limit(FIRESTORE_QUERY_LIMIT)
            )
          );
          await updateDoc(classRef, {
            studentCount: studentsSnap.size,
            updatedAt: new Date().toISOString(),
          });
        } catch {
          // non-fatal
        }
      }

      return { message: 'Student deleted successfully' };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('DELETE_STUDENT', { id: studentId }, uid);
        return { message: 'Student deleted locally and will sync when online' };
      }
      handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
    }
  },

  // -------------------------------------------------------------
  // CHECKING SESSIONS
  // -------------------------------------------------------------
  async getCheckingSessions(
    classId?: string,
    userId?: string
  ): Promise<{ sessions: CheckingSession[] }> {
    const uid = getValidUserId(userId);
    const cacheKey = `checking_sessions_${uid}_${classId || 'all'}`;

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      const allSessions = getDemoSessions(uid);
      const filtered = classId ? allSessions.filter((s) => s.classId === classId) : allSessions;
      return { sessions: filtered };
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<unknown>(cacheKey, uid);
        if (cached) return { sessions: sortSessionsDesc(unwrapArray<CheckingSession>(cached, 'sessions')) };
      }

      const q = classId
        ? query(
            collection(db, 'checkingSessions'),
            where('userId', '==', uid),
            where('classId', '==', classId),
            limit(FIRESTORE_QUERY_LIMIT)
          )
        : query(
            collection(db, 'checkingSessions'),
            where('userId', '==', uid),
            limit(FIRESTORE_QUERY_LIMIT)
          );
      const snap = await getDocs(q);
      const sessions = sortSessionsDesc(snap.docs.map((d) => d.data() as CheckingSession));
      localQueue.setCachedEntity(cacheKey, sessions, uid);
      return { sessions };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<unknown>(cacheKey, uid);
        if (cached) return { sessions: sortSessionsDesc(unwrapArray<CheckingSession>(cached, 'sessions')) };
      }
      handleFirestoreError(error, OperationType.LIST, 'checkingSessions');
    }
  },

  async getSessionById(
    sessionId: string,
    userId?: string
  ): Promise<{ session: CheckingSession }> {
    const uid = getValidUserId(userId);
    const cacheKey = `session_${sessionId}`;

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      const found = getDemoSessions(uid).find((s) => s.id === sessionId);
      if (!found) throw new Error(`Checking session "${sessionId}" not found.`);
      return { session: found };
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<CheckingSession>(cacheKey, uid);
        if (cached) return { session: cached };
      }

      const sessRef = doc(db, 'checkingSessions', sessionId);
      const snap = await getDoc(sessRef);
      if (!snap.exists()) {
        throw new Error(`Checking session "${sessionId}" not found.`);
      }
      const session = snap.data() as CheckingSession;
      if (session.userId !== uid) {
        throw new Error('Access denied to this session.');
      }
      localQueue.setCachedEntity(cacheKey, session, uid);
      return { session };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<CheckingSession>(cacheKey, uid);
        if (cached) return { session: cached };
      }
      handleFirestoreError(error, OperationType.GET, `checkingSessions/${sessionId}`);
    }
  },

  async getCheckingSessionById(
    sessionId: string,
    userId?: string
  ): Promise<{ session: CheckingSession }> {
    return this.getSessionById(sessionId, userId);
  },

  async createCheckingSession(
    data: {
      classId: string;
      className?: string;
      subject?: string;
      date?: string;
      title?: string;
      records: Array<{
        studentId?: string;
        studentName: string;
        rollNumber: string;
        status: string;
        remarks?: string;
        notes?: string;
      }>;
    },
    userId?: string
  ): Promise<{ session: CheckingSession }> {
    const uid = getValidUserId(userId);
    const sessionId = generateSafeId('sess');
    const now = new Date().toISOString();
    const sessionDate = data.date || now;

    const totalStudents = data.records.length;
    const completeCount = data.records.filter((r) => r.status === 'COMPLETE').length;
    const incompleteCount = data.records.filter((r) => r.status === 'INCOMPLETE').length;
    const notSubmittedCount = data.records.filter((r) => r.status === 'NOT_SUBMITTED').length;
    const absentCount = data.records.filter((r) => r.status === 'ABSENT').length;

    const percentage = totalStudents > 0 ? Math.round((completeCount / totalStudents) * 100) : 0;

    let className = data.className || 'Class';
    let subject = data.subject || 'Subject';

    if ((!data.className || !data.subject) && !isDemoUser(uid)) {
      try {
        const classRef = doc(db, 'classes', data.classId);
        const classSnap = await getDoc(classRef);
        if (classSnap.exists()) {
          const cData = classSnap.data() as ClassItem;
          className = cData.name;
          subject = cData.subject;
        }
      } catch {
        // fallback to provided values
      }
    }

    const cleanRecords = data.records.map((r) => ({
      studentId: r.studentId || '',
      studentName: r.studentName || '',
      rollNumber: r.rollNumber || '',
      status: r.status || 'COMPLETE',
      remarks: (r.remarks || r.notes || '').trim(),
    }));

    const session: CheckingSession = {
      id: sessionId,
      userId: uid,
      classId: data.classId,
      className,
      subject,
      date: sessionDate,
      title: data.title || `${subject} Notebook Checking`,
      totalStudents,
      completeCount,
      incompleteCount,
      notSubmittedCount,
      absentCount,
      percentage,
      records: cleanRecords as any,
      createdAt: now,
      updatedAt: now,
    };

    const sanitizedSession = sanitizeForFirestore(session) as CheckingSession;
    localQueue.setCachedEntity(`session_${sessionId}`, sanitizedSession, uid);

    if (isDemoUser(uid)) {
      const allSessions = getDemoSessions(uid);
      setDemoSessions(uid, [sanitizedSession, ...allSessions]);

      // Update demo students' latest status
      const recordMap = new Map(cleanRecords.map((r) => [r.studentId, r.status as CheckingStatus]));
      setDemoStudents(
        uid,
        getDemoStudents(uid).map((st) => {
          const nextStatus = recordMap.get(st.id);
          return nextStatus
            ? { ...st, lastCheckingStatus: nextStatus, lastCheckedDate: sessionDate, updatedAt: now }
            : st;
        })
      );

      // Update demo class completion rate
      setDemoClasses(
        uid,
        getDemoClasses(uid).map((c) =>
          c.id === data.classId
            ? { ...c, completionRate: percentage, checkedPercentage: percentage, updatedAt: now }
            : c
        )
      );

      return { session: sanitizedSession };
    }

    if (!isOnline()) {
      localQueue.enqueue('SAVE_CHECKING_SESSION', sanitizedSession, uid);
      return { session: sanitizedSession };
    }

    try {
      const sessRef = doc(db, 'checkingSessions', sessionId);
      await setDoc(sessRef, sanitizedSession);

      const batch = writeBatch(db);
      for (const record of cleanRecords) {
        if (record.studentId) {
          const studentRef = doc(db, 'students', record.studentId);
          batch.update(
            studentRef,
            sanitizeForFirestore({
              lastCheckingStatus: record.status,
              lastCheckedDate: sessionDate,
              updatedAt: now,
            })
          );
        }
      }

      const classRef = doc(db, 'classes', data.classId);
      batch.update(
        classRef,
        sanitizeForFirestore({
          completionRate: percentage,
          checkedPercentage: percentage,
          updatedAt: now,
        })
      );

      await batch.commit();
      return { session: sanitizedSession };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        localQueue.enqueue('SAVE_CHECKING_SESSION', sanitizedSession, uid);
        return { session: sanitizedSession };
      }
      handleFirestoreError(error, OperationType.CREATE, `checkingSessions/${sessionId}`);
    }
  },

  // -------------------------------------------------------------
  // DASHBOARD & REPORTS AGGREGATION
  // -------------------------------------------------------------
  async getDashboard(userId?: string): Promise<DashboardStats> {
    const uid = getValidUserId(userId);
    const cacheKey = `dashboard_${uid}`;

    const computeDashboard = (
      classes: ClassItem[],
      students: Student[],
      sessions: CheckingSession[]
    ): DashboardStats => {
      const sortedSessions = sortSessionsDesc(sessions);
      const pendingChecks = students.filter(
        (s) => !s.lastCheckingStatus || s.lastCheckingStatus !== 'COMPLETE'
      ).length;

      let totalComplete = 0;
      let totalAssessed = 0;
      sortedSessions.slice(0, 10).forEach((s) => {
        totalComplete += s.completeCount || 0;
        totalAssessed += s.totalStudents || 0;
      });
      const checkingPercentage =
        totalAssessed > 0 ? Math.round((totalComplete / totalAssessed) * 100) : 0;

      return {
        totalClasses: classes.length,
        classesCount: classes.length,
        totalStudents: students.length,
        studentsCount: students.length,
        pendingChecks,
        pendingChecksCount: pendingChecks,
        checkingPercentage,
        recentCheckingPercentage: checkingPercentage,
        recentActivity: sortedSessions.slice(0, 5),
      };
    };

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      return computeDashboard(getDemoClasses(uid), getDemoStudents(uid), getDemoSessions(uid));
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<DashboardStats>(cacheKey, uid);
        if (cached) return cached;
      }

      const [classesSnap, studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
        getDocs(query(collection(db, 'students'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
        getDocs(query(collection(db, 'checkingSessions'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
      ]);

      const classes = classesSnap.docs.map((d) => normalizeClass(d.data() as ClassItem));
      const students = studentsSnap.docs.map((d) => d.data() as Student);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);

      const result = computeDashboard(classes, students, sessions);
      localQueue.setCachedEntity(cacheKey, result, uid);
      return result;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<DashboardStats>(cacheKey, uid);
        if (cached) return cached;
      }
      handleFirestoreError(error, OperationType.GET, 'dashboard');
    }
  },

  async getReports(userId?: string, range: ReportRange = 'month'): Promise<ReportSummary> {
    const uid = getValidUserId(userId);
    const cacheKey = `reports_${uid}_${range}`;

    if (isDemoUser(uid)) {
      this.seedSyntheticDemoDataIfEmpty(uid);
      return buildReportSummary(
        getDemoClasses(uid),
        getDemoStudents(uid),
        getDemoSessions(uid),
        range
      );
    }

    try {
      if (!isOnline()) {
        const cached = localQueue.getCachedEntity<ReportSummary>(cacheKey, uid);
        if (cached) return cached;
      }

      const [classesSnap, studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
        getDocs(query(collection(db, 'students'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
        getDocs(query(collection(db, 'checkingSessions'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
      ]);

      const classes = classesSnap.docs.map((d) => normalizeClass(d.data() as ClassItem));
      const students = studentsSnap.docs.map((d) => d.data() as Student);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);

      const result = buildReportSummary(classes, students, sessions, range);
      localQueue.setCachedEntity(cacheKey, result, uid);
      return result;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        const cached = localQueue.getCachedEntity<ReportSummary>(cacheKey, uid);
        if (cached) return cached;
      }
      handleFirestoreError(error, OperationType.GET, 'reports');
    }
  },

  // -------------------------------------------------------------
  // SMART REGISTER OCR SCANNER (Gemini Vision API)
  // -------------------------------------------------------------
  async scanRegisterOCR(imageBase64?: string): Promise<{
    success: boolean;
    provider: string;
    students: Array<{ name: string; rollNumber: string; notes?: string }>;
    detectedStudents: Array<{ name: string; rollNumber: string; notes?: string }>;
    detectedCount: number;
    error?: string;
  }> {
    if (!imageBase64) {
      throw new Error('Please provide an image of the register to scan.');
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          headers['Authorization'] = `Bearer ${idToken}`;
        } catch {
          // non-fatal
        }
      }

      const response = await fetch('/api/scanner/ocr', {
        method: 'POST',
        headers,
        body: JSON.stringify({ imageBase64 }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to scan register document.');
      }

      const students = Array.isArray(data.students) ? data.students : [];
      return {
        success: true,
        provider: data.provider || 'Gemini Vision OCR',
        students,
        detectedStudents: students,
        detectedCount: students.length,
      };
    } catch (err: any) {
      console.error('OCR Extraction error:', err);
      throw new Error(err.message || 'Error processing document with AI Vision.');
    }
  },

  // -------------------------------------------------------------
  // FULL DB BACKUP EXPORT
  // -------------------------------------------------------------
  async exportFullDB(userId?: string): Promise<{
    exportedAt: string;
    version: string;
    domain: string;
    classes: ClassItem[];
    students: Student[];
    checkingSessions: CheckingSession[];
  }> {
    const uid = getValidUserId(userId);
    const [classesRes, studentsRes, sessionsRes] = await Promise.all([
      this.getClasses(uid),
      this.getStudents(undefined, uid),
      this.getCheckingSessions(undefined, uid),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      domain: APP_DOMAIN,
      classes: classesRes.classes,
      students: studentsRes.students,
      checkingSessions: sessionsRes.sessions,
    };
  },

  // -------------------------------------------------------------
  // SEED DEFAULT STARTER CLASS FOR NEW TEACHER
  // -------------------------------------------------------------
  async seedStarterDataForNewTeacher(userId: string, _teacherName: string): Promise<void> {
    if (isDemoUser(userId)) {
      this.seedSyntheticDemoDataIfEmpty(userId);
      return;
    }

    try {
      const classesRes = await this.getClasses(userId);
      if (classesRes.classes.length > 0) return;

      const now = new Date().toISOString();
      const classId = generateSafeId('cls');
      const starterClass: ClassItem = {
        id: classId,
        userId,
        name: 'Class 9-A',
        section: 'A',
        subject: 'Science',
        academicYear: getCurrentAcademicYear(),
        description: 'Physical & Chemical Sciences',
        color: '#2563EB',
        status: 'active',
        studentCount: 5,
        completionRate: 80,
        checkedPercentage: 80,
        createdAt: now,
        updatedAt: now,
      };

      const classRef = doc(db, 'classes', classId);
      await setDoc(classRef, sanitizeForFirestore(starterClass));

      const starterStudents = [
        { name: 'Aarav Sharma', rollNumber: '01', notes: 'Consistently completes work on time', status: 'COMPLETE' as CheckingStatus },
        { name: 'Diya Patel', rollNumber: '02', notes: 'Excellent diagram illustration', status: 'COMPLETE' as CheckingStatus },
        { name: 'Ishaan Verma', rollNumber: '03', notes: 'Needs index check', status: 'INCOMPLETE' as CheckingStatus },
        { name: 'Ananya Gupta', rollNumber: '04', notes: 'Clear handwriting', status: 'COMPLETE' as CheckingStatus },
        { name: 'Rohan Mehra', rollNumber: '05', notes: 'Pending unit 2 corrections', status: 'COMPLETE' as CheckingStatus },
      ];

      const batch = writeBatch(db);
      const records: Array<{ studentId: string; studentName: string; rollNumber: string; status: CheckingStatus; remarks: string }> = [];

      starterStudents.forEach((s) => {
        const studentId = generateSafeId('std');
        const studentRef = doc(db, 'students', studentId);
        batch.set(studentRef, {
          id: studentId,
          userId,
          classId,
          name: s.name,
          rollNumber: s.rollNumber,
          notes: s.notes,
          lastCheckingStatus: s.status,
          lastCheckedDate: now,
          createdAt: now,
          updatedAt: now,
        });
        records.push({
          studentId,
          studentName: s.name,
          rollNumber: s.rollNumber,
          status: s.status,
          remarks: s.notes,
        });
      });

      const sessionId = generateSafeId('sess');
      const sessRef = doc(db, 'checkingSessions', sessionId);
      batch.set(sessRef, {
        id: sessionId,
        userId,
        classId,
        className: 'Class 9-A',
        subject: 'Science',
        date: now,
        title: 'Chapter 1: Force & Motion',
        totalStudents: 5,
        completeCount: 4,
        incompleteCount: 1,
        notSubmittedCount: 0,
        absentCount: 0,
        percentage: 80,
        records,
        createdAt: now,
        updatedAt: now,
      });

      await batch.commit();
    } catch (err) {
      console.warn('Could not seed starter data:', err);
    }
  },

  seedSyntheticDemoDataIfEmpty(userId: string = DEMO_USER_ID): void {
    const existingClasses = getDemoClasses(userId);
    if (existingClasses.length > 0) return;

    const now = new Date().toISOString();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const class1Id = 'cls_demo_9a';
    const class2Id = 'cls_demo_10b';

    const demoClasses: ClassItem[] = [
      {
        id: class1Id,
        userId,
        name: 'Class 9-A',
        section: 'A',
        subject: 'Science',
        academicYear: getCurrentAcademicYear(),
        description: 'Physical & Natural Sciences',
        color: '#2563EB',
        status: 'active',
        studentCount: 6,
        completionRate: 67,
        checkedPercentage: 67,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: class2Id,
        userId,
        name: 'Class 10-B',
        section: 'B',
        subject: 'Mathematics',
        academicYear: getCurrentAcademicYear(),
        description: 'Algebra & Geometry',
        color: '#7C3AED',
        status: 'active',
        studentCount: 5,
        completionRate: 60,
        checkedPercentage: 60,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
    ];

    const demoStudents: Student[] = [
      { id: 'std_demo_1', userId, classId: class1Id, name: 'Aarav Sharma', rollNumber: '01', notes: 'Consistently completes work', lastCheckingStatus: 'COMPLETE', lastCheckedDate: now, createdAt: now, updatedAt: now },
      { id: 'std_demo_2', userId, classId: class1Id, name: 'Riya Patel', rollNumber: '02', notes: 'Neat notebook index', lastCheckingStatus: 'COMPLETE', lastCheckedDate: now, createdAt: now, updatedAt: now },
      { id: 'std_demo_3', userId, classId: class1Id, name: 'Vivaan Mehta', rollNumber: '03', notes: 'Formulas missing', lastCheckingStatus: 'INCOMPLETE', lastCheckedDate: now, createdAt: now, updatedAt: now },
      { id: 'std_demo_4', userId, classId: class1Id, name: 'Ananya Verma', rollNumber: '04', notes: 'Well organized work', lastCheckingStatus: 'COMPLETE', lastCheckedDate: now, createdAt: now, updatedAt: now },
      { id: 'std_demo_5', userId, classId: class1Id, name: 'Rohan Gupta', rollNumber: '05', notes: 'Pending unit corrections', lastCheckingStatus: 'NOT_SUBMITTED', lastCheckedDate: now, createdAt: now, updatedAt: now },
      { id: 'std_demo_6', userId, classId: class1Id, name: 'Ishita Sen', rollNumber: '06', notes: 'Good diagrams', lastCheckingStatus: 'COMPLETE', lastCheckedDate: now, createdAt: now, updatedAt: now },

      { id: 'std_demo_7', userId, classId: class2Id, name: 'Aditya Nair', rollNumber: '01', notes: 'All sets complete', lastCheckingStatus: 'COMPLETE', lastCheckedDate: yesterday, createdAt: yesterday, updatedAt: yesterday },
      { id: 'std_demo_8', userId, classId: class2Id, name: 'Pooja Iyer', rollNumber: '02', notes: 'Neat diagrams', lastCheckingStatus: 'COMPLETE', lastCheckedDate: yesterday, createdAt: yesterday, updatedAt: yesterday },
      { id: 'std_demo_9', userId, classId: class2Id, name: 'Kabir Das', rollNumber: '03', notes: 'Ex 5.2 missing', lastCheckingStatus: 'INCOMPLETE', lastCheckedDate: yesterday, createdAt: yesterday, updatedAt: yesterday },
      { id: 'std_demo_10', userId, classId: class2Id, name: 'Sneha Kulkarni', rollNumber: '04', notes: 'Checked', lastCheckingStatus: 'COMPLETE', lastCheckedDate: yesterday, createdAt: yesterday, updatedAt: yesterday },
      { id: 'std_demo_11', userId, classId: class2Id, name: 'Tanmay Joshi', rollNumber: '05', notes: 'Absent last Friday', lastCheckingStatus: 'ABSENT', lastCheckedDate: yesterday, createdAt: yesterday, updatedAt: yesterday },
    ];

    const demoSessions: CheckingSession[] = [
      {
        id: 'sess_demo_1',
        userId,
        classId: class1Id,
        className: 'Class 9-A',
        subject: 'Science',
        date: now,
        title: 'Class 9-A • Science Checking',
        totalStudents: 6,
        completeCount: 4,
        incompleteCount: 1,
        notSubmittedCount: 1,
        absentCount: 0,
        percentage: 67,
        records: [
          { studentId: 'std_demo_1', studentName: 'Aarav Sharma', rollNumber: '01', status: 'COMPLETE', remarks: 'Good work' },
          { studentId: 'std_demo_2', studentName: 'Riya Patel', rollNumber: '02', status: 'COMPLETE', remarks: 'Neat notebook' },
          { studentId: 'std_demo_3', studentName: 'Vivaan Mehta', rollNumber: '03', status: 'INCOMPLETE', remarks: 'Formulas missing' },
          { studentId: 'std_demo_4', studentName: 'Ananya Verma', rollNumber: '04', status: 'COMPLETE', remarks: 'Well organized' },
          { studentId: 'std_demo_5', studentName: 'Rohan Gupta', rollNumber: '05', status: 'NOT_SUBMITTED', remarks: 'Pending corrections' },
          { studentId: 'std_demo_6', studentName: 'Ishita Sen', rollNumber: '06', status: 'COMPLETE', remarks: 'Good diagrams' },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sess_demo_2',
        userId,
        classId: class2Id,
        className: 'Class 10-B',
        subject: 'Mathematics',
        date: yesterday,
        title: 'Class 10-B • Algebra Notebook Check',
        totalStudents: 5,
        completeCount: 3,
        incompleteCount: 1,
        notSubmittedCount: 0,
        absentCount: 1,
        percentage: 60,
        records: [
          { studentId: 'std_demo_7', studentName: 'Aditya Nair', rollNumber: '01', status: 'COMPLETE', remarks: 'All sets complete' },
          { studentId: 'std_demo_8', studentName: 'Pooja Iyer', rollNumber: '02', status: 'COMPLETE', remarks: 'Neat diagrams' },
          { studentId: 'std_demo_9', studentName: 'Kabir Das', rollNumber: '03', status: 'INCOMPLETE', remarks: 'Ex 5.2 missing' },
          { studentId: 'std_demo_10', studentName: 'Sneha Kulkarni', rollNumber: '04', status: 'COMPLETE', remarks: 'Checked' },
          { studentId: 'std_demo_11', studentName: 'Tanmay Joshi', rollNumber: '05', status: 'ABSENT', remarks: 'Absent' },
        ],
        createdAt: yesterday,
        updatedAt: yesterday,
      },
    ];

    setDemoClasses(userId, demoClasses);
    setDemoStudents(userId, demoStudents);
    setDemoSessions(userId, demoSessions);
  },

  async resetSeedData(userId?: string): Promise<void> {
    const uid = getValidUserId(userId);

    if (isDemoUser(uid)) {
      localQueue.clearUserCache(uid);
      this.seedSyntheticDemoDataIfEmpty(uid);
      return;
    }

    try {
      const [classesSnap, studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
        getDocs(query(collection(db, 'students'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
        getDocs(query(collection(db, 'checkingSessions'), where('userId', '==', uid), limit(FIRESTORE_QUERY_LIMIT))),
      ]);

      const deleteBatch = writeBatch(db);
      classesSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
      studentsSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
      sessionsSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
      await deleteBatch.commit();

      localQueue.clearUserCache(uid);
      await this.seedStarterDataForNewTeacher(uid, auth.currentUser?.displayName || 'Teacher');
    } catch (err) {
      console.error('Error resetting seed data:', err);
      throw err;
    }
  },
};
