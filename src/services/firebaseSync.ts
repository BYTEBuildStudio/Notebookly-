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
  writeBatch,
} from 'firebase/firestore';
import { db, auth, APP_DOMAIN, OperationType, handleFirestoreError } from '../lib/firebase';
import {
  ClassItem,
  Student,
  CheckingSession,
  UserProfile,
  DashboardStats,
  ReportSummary,
} from '../types';
import { localQueue, QueuedAction } from './localQueue';
import { getCurrentAcademicYear } from '../utils/academicYear';

function getValidUserId(explicitUserId?: string): string {
  const uid = explicitUserId || auth.currentUser?.uid;
  if (!uid) {
    throw new Error('User is not authenticated. Please sign in to continue.');
  }
  return uid.trim();
}

function generateSafeId(prefix: string): string {
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).substring(2, 8);
  return `${prefix}_${timestamp}_${randomStr}`;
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

        // Update students in background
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

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<UserProfile>(cacheKey);
        if (cached) return cached;
      }

      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        const profile = {
          ...data,
          schoolName: data.school || data.schoolName || '',
          domain: APP_DOMAIN,
        };
        localQueue.setCachedEntity(cacheKey, profile);
        return profile;
      }
      return null;
    } catch (error) {
      const cached = localQueue.getCachedEntity<UserProfile>(cacheKey);
      if (cached) return cached;
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  },

  async saveUserProfile(user: Partial<UserProfile> & { id?: string; email?: string; name?: string }) {
    const uid = getValidUserId(user.id);
    const email = user.email || auth.currentUser?.email || 'teacher@school.com';
    const name = user.name || auth.currentUser?.displayName || 'Teacher';

    const dataToSave: Record<string, any> = {
      id: uid,
      name,
      email,
      school: user.school || user.schoolName || '',
      subjects: user.subjects || ['Science', 'Mathematics'],
      academicYear: user.academicYear || getCurrentAcademicYear(),
      domain: APP_DOMAIN,
      updatedAt: new Date().toISOString(),
    };
    if (user.createdAt) {
      dataToSave.createdAt = user.createdAt;
    } else {
      dataToSave.createdAt = new Date().toISOString();
    }

    const sanitized = sanitizeForFirestore(dataToSave);
    localQueue.setCachedEntity(`user_profile_${uid}`, sanitized);

    if (!navigator.onLine) {
      localQueue.enqueue('UPDATE_PROFILE', sanitized, uid);
      return sanitized as UserProfile;
    }

    try {
      const userRef = doc(db, 'users', uid);
      await setDoc(userRef, sanitized, { merge: true });
      return sanitized as UserProfile;
    } catch (error) {
      localQueue.enqueue('UPDATE_PROFILE', sanitized, uid);
      return sanitized as UserProfile;
    }
  },

  // -------------------------------------------------------------
  // CLASSES
  // -------------------------------------------------------------
  async getClasses(userId?: string): Promise<{ classes: ClassItem[] }> {
    const uid = getValidUserId(userId);
    const cacheKey = `classes_${uid}`;

    if (uid === 'synthetic-demo-teacher') {
      const cached = localQueue.getCachedEntity<{ classes: ClassItem[] } | ClassItem[]>(cacheKey, uid);
      if (cached) {
        return Array.isArray(cached) ? { classes: cached } : cached;
      }
      return { classes: [] };
    }

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<ClassItem[]>(cacheKey, uid);
        if (cached) return { classes: cached };
      }

      const q = query(collection(db, 'classes'), where('userId', '==', uid));
      const snap = await getDocs(q);
      const classes = snap.docs.map((d) => d.data() as ClassItem);
      classes.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      localQueue.setCachedEntity(cacheKey, classes, uid);
      return { classes };
    } catch (error) {
      const cached = localQueue.getCachedEntity<ClassItem[]>(cacheKey, uid);
      if (cached) return { classes: cached };
      handleFirestoreError(error, OperationType.LIST, 'classes');
    }
  },

  async getClassById(classId: string, userId?: string): Promise<{
    classItem: ClassItem;
    students: Student[];
    sessions: CheckingSession[];
  }> {
    const uid = getValidUserId(userId);
    const cacheKey = `class_detail_${classId}`;

    if (uid === 'synthetic-demo-teacher') {
      const classesData = localQueue.getCachedEntity<{ classes: ClassItem[] }>(`classes_${uid}`, uid);
      const classItem = classesData?.classes?.find((c) => c.id === classId);
      if (!classItem) throw new Error(`Class with ID "${classId}" was not found.`);
      const allStudents = localQueue.getCachedEntity<{ students: Student[] }>(`students_all_${uid}`, uid)?.students || [];
      const students = allStudents.filter((s) => s.classId === classId);
      const allSessions = localQueue.getCachedEntity<{ sessions: CheckingSession[] }>(`sessions_${uid}`, uid)?.sessions || [];
      const sessions = allSessions.filter((s) => s.classId === classId);
      return { classItem, students, sessions };
    }

    try {
      if (!navigator.onLine) {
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
      const classItem = snap.data() as ClassItem;
      if (classItem.userId !== uid) {
        throw new Error('Access denied to this class.');
      }

      // Fetch students for this class
      const studentsQuery = query(
        collection(db, 'students'),
        where('userId', '==', uid),
        where('classId', '==', classId)
      );
      const studentsSnap = await getDocs(studentsQuery);
      const students = studentsSnap.docs.map((d) => d.data() as Student);
      students.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }));

      // Fetch sessions for this class
      const sessionsQuery = query(
        collection(db, 'checkingSessions'),
        where('userId', '==', uid),
        where('classId', '==', classId)
      );
      const sessionsSnap = await getDocs(sessionsQuery);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);
      sessions.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      const result = { classItem, students, sessions };
      localQueue.setCachedEntity(cacheKey, result);
      return result;
    } catch (error) {
      const cached = localQueue.getCachedEntity<{
        classItem: ClassItem;
        students: Student[];
        sessions: CheckingSession[];
      }>(cacheKey);
      if (cached) return cached;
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

    const newClass: ClassItem = {
      id: classId,
      userId: uid,
      name: data.name.trim(),
      section: (data.section || 'A').trim().toUpperCase(),
      subject: data.subject.trim(),
      academicYear: data.academicYear.trim() || getCurrentAcademicYear(),
      description: (data.description || '').trim(),
      color: data.color || randomColor,
      studentCount: 0,
      completionRate: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sanitizedClass = sanitizeForFirestore(newClass);

    // Update local cache
    const currentClasses = localQueue.getCachedEntity<ClassItem[]>(`classes_${uid}`, uid) || [];
    localQueue.setCachedEntity(`classes_${uid}`, [sanitizedClass, ...currentClasses], uid);

    if (uid === 'synthetic-demo-teacher') {
      return { classItem: sanitizedClass };
    }

    if (!navigator.onLine) {
      localQueue.enqueue('CREATE_CLASS', sanitizedClass, uid);
      return { classItem: sanitizedClass };
    }

    try {
      const classRef = doc(db, 'classes', classId);
      await setDoc(classRef, sanitizedClass);
      return { classItem: sanitizedClass };
    } catch (error) {
      localQueue.enqueue('CREATE_CLASS', sanitizedClass, uid);
      return { classItem: sanitizedClass };
    }
  },

  async updateClass(classId: string, data: Partial<ClassItem>, userId?: string): Promise<{ classItem: ClassItem }> {
    const uid = getValidUserId(userId);
    const updatePayload = sanitizeForFirestore({
      ...data,
      updatedAt: new Date().toISOString(),
    });

    if (!navigator.onLine) {
      localQueue.enqueue('UPDATE_CLASS', { id: classId, data: updatePayload }, uid);
      return { classItem: { id: classId, userId: uid, ...updatePayload } as ClassItem };
    }

    try {
      const classRef = doc(db, 'classes', classId);
      await updateDoc(classRef, updatePayload);
      const snap = await getDoc(classRef);
      return { classItem: snap.data() as ClassItem };
    } catch (error) {
      localQueue.enqueue('UPDATE_CLASS', { id: classId, data: updatePayload }, uid);
      return { classItem: { id: classId, userId: uid, ...updatePayload } as ClassItem };
    }
  },

  async deleteClass(classId: string, userId?: string): Promise<{ message: string }> {
    const uid = getValidUserId(userId);

    // Update local cached classes immediately
    const cachedClasses = localQueue.getCachedEntity<ClassItem[]>(`classes_${uid}`) || [];
    localQueue.setCachedEntity(
      `classes_${uid}`,
      cachedClasses.filter((c) => c.id !== classId)
    );

    if (!navigator.onLine) {
      localQueue.enqueue('DELETE_CLASS', { id: classId }, uid);
      return { message: 'Class scheduled for deletion when online.' };
    }

    try {
      const batch = writeBatch(db);

      // Delete the class doc
      const classRef = doc(db, 'classes', classId);
      batch.delete(classRef);

      // Also clean up associated students
      const studentsQuery = query(
        collection(db, 'students'),
        where('userId', '==', uid),
        where('classId', '==', classId)
      );
      const studentsSnap = await getDocs(studentsQuery);
      studentsSnap.docs.forEach((docSnap) => batch.delete(docSnap.ref));

      // Also clean up associated sessions
      const sessionsQuery = query(
        collection(db, 'checkingSessions'),
        where('userId', '==', uid),
        where('classId', '==', classId)
      );
      const sessionsSnap = await getDocs(sessionsQuery);
      sessionsSnap.docs.forEach((docSnap) => batch.delete(docSnap.ref));

      await batch.commit();
      return { message: 'Class and associated data deleted successfully' };
    } catch (error) {
      localQueue.enqueue('DELETE_CLASS', { id: classId }, uid);
      return { message: 'Class deleted locally and will sync when online' };
    }
  },

  // -------------------------------------------------------------
  // STUDENTS
  // -------------------------------------------------------------
  async getStudents(classId?: string, userId?: string): Promise<{ students: Student[] }> {
    const uid = getValidUserId(userId);
    const cacheKey = `students_${uid}_${classId || 'all'}`;

    if (uid === 'synthetic-demo-teacher') {
      const allStudents = localQueue.getCachedEntity<{ students: Student[] }>(`students_all_${uid}`, uid)?.students || [];
      const filtered = classId ? allStudents.filter((s) => s.classId === classId) : allStudents;
      return { students: filtered };
    }

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<Student[]>(cacheKey, uid);
        if (cached) return { students: cached };
      }

      let q = query(collection(db, 'students'), where('userId', '==', uid));
      if (classId) {
        q = query(collection(db, 'students'), where('userId', '==', uid), where('classId', '==', classId));
      }
      const snap = await getDocs(q);
      const students = snap.docs.map((d) => d.data() as Student);
      students.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }));
      localQueue.setCachedEntity(cacheKey, students);
      return { students };
    } catch (error) {
      const cached = localQueue.getCachedEntity<Student[]>(cacheKey);
      if (cached) return { students: cached };
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
  },

  async getStudentById(studentId: string, userId?: string): Promise<{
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

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<any>(cacheKey);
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

      // Fetch class details
      let classItem: ClassItem | undefined;
      try {
        const classRef = doc(db, 'classes', student.classId);
        const classSnap = await getDoc(classRef);
        if (classSnap.exists()) {
          classItem = classSnap.data() as ClassItem;
        }
      } catch {
        // Non-fatal
      }

      // Fetch checking sessions history for this student's class
      const sessionsQuery = query(
        collection(db, 'checkingSessions'),
        where('userId', '==', uid),
        where('classId', '==', student.classId)
      );
      const sessionsSnap = await getDocs(sessionsQuery);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);

      const history: Array<{
        sessionId: string;
        date: string;
        title: string;
        subject: string;
        status: string;
        remarks?: string;
      }> = [];

      let complete = 0;
      let incomplete = 0;
      let notSubmitted = 0;
      let absent = 0;

      sessions.forEach((s) => {
        const record = s.records?.find(
          (r: any) =>
            r.studentId === student.id ||
            r.rollNumber === student.rollNumber ||
            r.studentName?.toLowerCase() === student.name.toLowerCase()
        );
        if (record) {
          history.push({
            sessionId: s.id,
            date: s.date,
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

      history.sort((a, b) => b.date.localeCompare(a.date));

      const result = {
        student,
        classItem,
        history,
        stats: {
          totalChecks: history.length,
          complete,
          incomplete,
          notSubmitted,
          absent,
        },
      };

      localQueue.setCachedEntity(cacheKey, result);
      return result;
    } catch (error) {
      const cached = localQueue.getCachedEntity<any>(cacheKey);
      if (cached) return cached;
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

    const newStudentData: Record<string, any> = {
      id: studentId,
      userId: uid,
      classId: data.classId,
      name: data.name.trim(),
      rollNumber: data.rollNumber.trim(),
      notes: cleanNotes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sanitizedStudent = sanitizeForFirestore(newStudentData) as Student;

    if (uid === 'synthetic-demo-teacher') {
      const allStudents = localQueue.getCachedEntity<Student[]>(`students_all_${uid}`, uid) || [];
      localQueue.setCachedEntity(`students_all_${uid}`, [...allStudents, sanitizedStudent], uid);
      return { student: sanitizedStudent };
    }

    if (!navigator.onLine) {
      localQueue.enqueue('CREATE_STUDENT', sanitizedStudent, uid);
      return { student: sanitizedStudent };
    }

    try {
      const studentRef = doc(db, 'students', studentId);
      await setDoc(studentRef, sanitizedStudent);

      // Update student count in class document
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
      localQueue.enqueue('CREATE_STUDENT', sanitizedStudent, uid);
      return { student: sanitizedStudent };
    }
  },

  async createBulkStudents(
    classId: string,
    students: Array<{ name: string; rollNumber?: string; notes?: string }>,
    userId?: string
  ): Promise<{ count: number; students: Student[] }> {
    const uid = getValidUserId(userId);
    const batch = writeBatch(db);
    const createdStudents: Student[] = [];

    students.forEach((s, idx) => {
      if (!s.name || !s.name.trim()) return;
      const studentId = generateSafeId('std');
      const roll = s.rollNumber && s.rollNumber.trim() ? s.rollNumber.trim() : String(idx + 1).padStart(2, '0');
      const student: Student = {
        id: studentId,
        userId: uid,
        classId,
        name: s.name.trim(),
        rollNumber: roll,
        notes: (s.notes || '').trim(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const sanitized = sanitizeForFirestore(student);
      const studentRef = doc(db, 'students', studentId);
      batch.set(studentRef, sanitized);
      createdStudents.push(sanitized);
    });

    try {
      await batch.commit();

      // Update class student count
      try {
        const classRef = doc(db, 'classes', classId);
        const studentsSnap = await getDocs(
          query(collection(db, 'students'), where('userId', '==', uid), where('classId', '==', classId))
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

  async updateStudent(studentId: string, data: Partial<Student>, userId?: string): Promise<{ student: Student }> {
    const uid = getValidUserId(userId);
    const payload = sanitizeForFirestore({
      ...data,
      updatedAt: new Date().toISOString(),
    });

    if (!navigator.onLine) {
      localQueue.enqueue('UPDATE_STUDENT', { id: studentId, data: payload }, uid);
      return { student: { id: studentId, userId: uid, ...payload } as Student };
    }

    try {
      const studentRef = doc(db, 'students', studentId);
      await updateDoc(studentRef, payload);
      const snap = await getDoc(studentRef);
      return { student: snap.data() as Student };
    } catch (error) {
      localQueue.enqueue('UPDATE_STUDENT', { id: studentId, data: payload }, uid);
      return { student: { id: studentId, userId: uid, ...payload } as Student };
    }
  },

  async deleteStudent(studentId: string, userId?: string): Promise<{ message: string }> {
    const uid = getValidUserId(userId);
    if (!navigator.onLine) {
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

      // Decrement student count
      if (classId) {
        try {
          const classRef = doc(db, 'classes', classId);
          const studentsSnap = await getDocs(
            query(collection(db, 'students'), where('userId', '==', uid), where('classId', '==', classId))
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
      localQueue.enqueue('DELETE_STUDENT', { id: studentId }, uid);
      return { message: 'Student deleted locally and will sync when online' };
    }
  },

  // -------------------------------------------------------------
  // CHECKING SESSIONS
  // -------------------------------------------------------------
  async getCheckingSessions(classId?: string, userId?: string): Promise<{ sessions: CheckingSession[] }> {
    const uid = getValidUserId(userId);
    const cacheKey = `checking_sessions_${uid}_${classId || 'all'}`;

    if (uid === 'synthetic-demo-teacher') {
      const allSessions = localQueue.getCachedEntity<{ sessions: CheckingSession[] }>(`sessions_${uid}`, uid)?.sessions || [];
      const filtered = classId ? allSessions.filter((s) => s.classId === classId) : allSessions;
      return { sessions: filtered };
    }

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<CheckingSession[]>(cacheKey, uid);
        if (cached) return { sessions: cached };
      }

      let q = query(collection(db, 'checkingSessions'), where('userId', '==', uid));
      if (classId) {
        q = query(collection(db, 'checkingSessions'), where('userId', '==', uid), where('classId', '==', classId));
      }
      const snap = await getDocs(q);
      const sessions = snap.docs.map((d) => d.data() as CheckingSession);
      sessions.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      localQueue.setCachedEntity(cacheKey, sessions);
      return { sessions };
    } catch (error) {
      const cached = localQueue.getCachedEntity<CheckingSession[]>(cacheKey);
      if (cached) return { sessions: cached };
      handleFirestoreError(error, OperationType.LIST, 'checkingSessions');
    }
  },

  async getSessionById(sessionId: string, userId?: string): Promise<{ session: CheckingSession }> {
    const uid = getValidUserId(userId);
    const cacheKey = `session_${sessionId}`;

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<CheckingSession>(cacheKey);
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
      localQueue.setCachedEntity(cacheKey, session);
      return { session };
    } catch (error) {
      const cached = localQueue.getCachedEntity<CheckingSession>(cacheKey);
      if (cached) return { session: cached };
      handleFirestoreError(error, OperationType.GET, `checkingSessions/${sessionId}`);
    }
  },

  async getCheckingSessionById(sessionId: string, userId?: string): Promise<{ session: CheckingSession }> {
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
    const sessionDate = data.date || new Date().toISOString();

    const totalStudents = data.records.length;
    const completeCount = data.records.filter((r) => r.status === 'COMPLETE').length;
    const incompleteCount = data.records.filter((r) => r.status === 'INCOMPLETE').length;
    const notSubmittedCount = data.records.filter((r) => r.status === 'NOT_SUBMITTED').length;
    const absentCount = data.records.filter((r) => r.status === 'ABSENT').length;

    const percentage = totalStudents > 0 ? Math.round((completeCount / totalStudents) * 100) : 0;

    let className = data.className || 'Class';
    let subject = data.subject || 'Subject';

    if (!data.className || !data.subject) {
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
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sanitizedSession = sanitizeForFirestore(session) as CheckingSession;
    localQueue.setCachedEntity(`session_${sessionId}`, sanitizedSession, uid);

    if (uid === 'synthetic-demo-teacher') {
      const allSessions = localQueue.getCachedEntity<CheckingSession[]>(`sessions_${uid}`, uid) || [];
      localQueue.setCachedEntity(`sessions_${uid}`, [sanitizedSession, ...allSessions], uid);
      return { session: sanitizedSession };
    }

    if (!navigator.onLine) {
      localQueue.enqueue('SAVE_CHECKING_SESSION', sanitizedSession, uid);
      return { session: sanitizedSession };
    }

    try {
      const sessRef = doc(db, 'checkingSessions', sessionId);
      await setDoc(sessRef, sanitizedSession);

      // Update each student's last checked status in background
      const batch = writeBatch(db);
      for (const record of cleanRecords) {
        if (record.studentId) {
          const studentRef = doc(db, 'students', record.studentId);
          batch.update(
            studentRef,
            sanitizeForFirestore({
              lastCheckingStatus: record.status,
              lastCheckedDate: sessionDate,
              updatedAt: new Date().toISOString(),
            })
          );
        }
      }

      // Update class completion rate
      const classRef = doc(db, 'classes', data.classId);
      batch.update(
        classRef,
        sanitizeForFirestore({
          completionRate: percentage,
          updatedAt: new Date().toISOString(),
        })
      );

      await batch.commit();
      return { session: sanitizedSession };
    } catch (error) {
      localQueue.enqueue('SAVE_CHECKING_SESSION', sanitizedSession, uid);
      return { session: sanitizedSession };
    }
  },

  // -------------------------------------------------------------
  // DASHBOARD & REPORTS AGGREGATION
  // -------------------------------------------------------------
  async getDashboard(userId?: string): Promise<DashboardStats> {
    const uid = getValidUserId(userId);
    const cacheKey = `dashboard_${uid}`;

    if (uid === 'synthetic-demo-teacher') {
      const classesData = await this.getClasses(uid);
      const studentsData = await this.getStudents(undefined, uid);
      const sessionsData = await this.getCheckingSessions(undefined, uid);
      const classes = classesData.classes;
      const students = studentsData.students;
      const sessions = sessionsData.sessions;
      return {
        classesCount: classes.length,
        totalClasses: classes.length,
        studentsCount: students.length,
        totalStudents: students.length,
        pendingChecksCount: 2,
        pendingChecks: 2,
        recentCheckingPercentage: 82,
        checkingPercentage: 82,
        recentActivity: sessions.slice(0, 5),
      };
    }

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<DashboardStats>(cacheKey, uid);
        if (cached) return cached;
      }

      const [classesSnap, studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'students'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'checkingSessions'), where('userId', '==', uid))),
      ]);

      const classes = classesSnap.docs.map((d) => d.data() as ClassItem);
      const students = studentsSnap.docs.map((d) => d.data() as Student);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);

      // Sort newest sessions
      sessions.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      // Pending checks: students who have not been checked or whose last status is NOT COMPLETE
      const pendingChecks = students.filter(
        (s) => !s.lastCheckingStatus || s.lastCheckingStatus !== 'COMPLETE'
      ).length;

      // Calculate overall completion percentage
      let totalComplete = 0;
      let totalAssessed = 0;
      sessions.slice(0, 10).forEach((s) => {
        totalComplete += s.completeCount || 0;
        totalAssessed += s.totalStudents || 0;
      });
      const checkingPercentage =
        totalAssessed > 0 ? Math.round((totalComplete / totalAssessed) * 100) : (classes.length > 0 ? 78 : 0);

      const result: DashboardStats = {
        totalClasses: classes.length,
        classesCount: classes.length,
        totalStudents: students.length,
        studentsCount: students.length,
        pendingChecks,
        pendingChecksCount: pendingChecks,
        checkingPercentage,
        recentCheckingPercentage: checkingPercentage,
        recentActivity: sessions.slice(0, 5),
      };

      localQueue.setCachedEntity(cacheKey, result, uid);
      return result;
    } catch (error) {
      const cached = localQueue.getCachedEntity<DashboardStats>(cacheKey, uid);
      if (cached) return cached;
      handleFirestoreError(error, OperationType.GET, 'dashboard');
    }
  },

  async getReports(userId?: string): Promise<ReportSummary> {
    const uid = getValidUserId(userId);
    const cacheKey = `reports_${uid}`;

    if (uid === 'synthetic-demo-teacher') {
      const classesData = await this.getClasses(uid);
      const classes = classesData.classes;
      return {
        overallCompletionRate: 82,
        overallRate: 82,
        overallPercentage: 82,
        totalChecksCount: 1,
        topClass: classes[0]?.name || 'Class 9-A',
        topPerformingClass: classes[0]?.name || 'Class 9-A',
        needsFollowup: 'None',
        needsFollowupClass: 'None',
        totalRecords: 11,
        statusBreakdown: { complete: 9, incomplete: 1, notSubmitted: 1, absent: 0 },
        classBreakdown: classes.map((c) => ({
          id: c.id,
          name: c.name,
          subject: c.subject,
          studentCount: c.studentCount || 6,
          completionRate: 82,
          checksCount: 1,
        })),
        classPerformance: classes.map((c) => ({
          className: c.name,
          percentage: 82,
          totalChecks: 1,
        })),
        attentionStudents: [],
      };
    }

    try {
      if (!navigator.onLine) {
        const cached = localQueue.getCachedEntity<ReportSummary>(cacheKey);
        if (cached) return cached;
      }

      const [classesSnap, studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'students'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'checkingSessions'), where('userId', '==', uid))),
      ]);

      const classes = classesSnap.docs.map((d) => d.data() as ClassItem);
      const students = studentsSnap.docs.map((d) => d.data() as Student);
      const sessions = sessionsSnap.docs.map((d) => d.data() as CheckingSession);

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

      // Class-by-class metrics
      const classPerformances = classes.map((c) => {
        const classSessions = sessions.filter((s) => s.classId === c.id);
        const classStudents = students.filter((s) => s.classId === c.id);
        let classComplete = 0;
        let classTotal = 0;
        classSessions.forEach((s) => {
          classComplete += s.completeCount || 0;
          classTotal += s.totalStudents || 0;
        });
        const rate = classTotal > 0 ? Math.round((classComplete / classTotal) * 100) : c.completionRate || 0;

        return {
          id: c.id,
          name: c.name,
          subject: c.subject,
          studentCount: classStudents.length || c.studentCount || 0,
          completionRate: rate,
          checksCount: classSessions.length,
        };
      });

      // Top performing and needs followup
      const sorted = [...classPerformances].sort((a, b) => b.completionRate - a.completionRate);
      const topClass = sorted.length > 0 ? sorted[0].name : 'None';
      const needsFollowupClass = sorted.length > 0 ? sorted[sorted.length - 1].name : 'None';

      // Attention Students: students whose last status is INCOMPLETE or NOT_SUBMITTED
      const classMap = new Map<string, string>();
      classes.forEach((c) => classMap.set(c.id, c.name));

      const attentionStudents = students
        .filter((s) => s.lastCheckingStatus === 'INCOMPLETE' || s.lastCheckingStatus === 'NOT_SUBMITTED')
        .slice(0, 6)
        .map((s) => ({
          id: s.id,
          name: s.name,
          rollNumber: s.rollNumber,
          className: classMap.get(s.classId) || 'Class',
          status: s.lastCheckingStatus || 'INCOMPLETE',
          reason: s.lastCheckingStatus === 'INCOMPLETE' ? 'Incomplete Notebook' : 'Not Submitted',
        }));

      const classPerformance = classPerformances.map((c) => ({
        className: c.name,
        percentage: c.completionRate,
        totalChecks: c.checksCount,
      }));

      const result: ReportSummary = {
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

      localQueue.setCachedEntity(cacheKey, result);
      return result;
    } catch (error) {
      const cached = localQueue.getCachedEntity<ReportSummary>(cacheKey);
      if (cached) return cached;
      handleFirestoreError(error, OperationType.GET, 'reports');
    }
  },

  // -------------------------------------------------------------
  // SMART REGISTER OCR SCANNER (Gemini 3.7 Vision API)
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
        provider: data.provider || 'Gemini 3.7 Flash Vision',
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
  async seedStarterDataForNewTeacher(userId: string, teacherName: string): Promise<void> {
    try {
      const classesRes = await this.getClasses(userId);
      if (classesRes.classes.length > 0) return; // already has data

      // Create starter class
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
        studentCount: 5,
        completionRate: 80,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const classRef = doc(db, 'classes', classId);
      await setDoc(classRef, starterClass);

      // Create starter students
      const students = [
        { name: 'Aarav Sharma', rollNumber: '01', notes: 'Consistently completes work on time' },
        { name: 'Diya Patel', rollNumber: '02', notes: 'Excellent diagram illustration' },
        { name: 'Ishaan Verma', rollNumber: '03', notes: 'Needs index check' },
        { name: 'Ananya Gupta', rollNumber: '04', notes: 'Clear handwriting' },
        { name: 'Rohan Mehra', rollNumber: '05', notes: 'Pending unit 2 corrections' },
      ];

      const batch = writeBatch(db);
      students.forEach((s) => {
        const studentId = generateSafeId('std');
        const studentRef = doc(db, 'students', studentId);
        batch.set(studentRef, {
          id: studentId,
          userId,
          classId,
          name: s.name,
          rollNumber: s.rollNumber,
          notes: s.notes,
          lastCheckingStatus: 'COMPLETE',
          lastCheckedDate: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      });

      // Create a sample checking session
      const sessionId = generateSafeId('sess');
      const sessRef = doc(db, 'checkingSessions', sessionId);
      batch.set(sessRef, {
        id: sessionId,
        userId,
        classId,
        className: 'Class 9-A',
        subject: 'Science',
        date: new Date().toISOString(),
        title: 'Chapter 1: Force & Motion',
        totalStudents: 5,
        completeCount: 4,
        incompleteCount: 1,
        notSubmittedCount: 0,
        absentCount: 0,
        percentage: 80,
        records: [
          { studentName: 'Aarav Sharma', rollNumber: '01', status: 'COMPLETE', remarks: 'Good work' },
          { studentName: 'Diya Patel', rollNumber: '02', status: 'COMPLETE', remarks: 'Neat notes' },
          { studentName: 'Ishaan Verma', rollNumber: '03', status: 'INCOMPLETE', remarks: 'Ex 1.4 missing' },
          { studentName: 'Ananya Gupta', rollNumber: '04', status: 'COMPLETE', remarks: 'Well organized' },
          { studentName: 'Rohan Mehra', rollNumber: '05', status: 'COMPLETE', remarks: 'Checked' },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      await batch.commit();
    } catch (err) {
      console.warn('Could not seed starter data:', err);
    }
  },

  seedSyntheticDemoDataIfEmpty(userId: string = 'synthetic-demo-teacher'): void {
    const classesKey = `classes_${userId}`;
    const studentsKey = `students_all_${userId}`;
    const sessionsKey = `sessions_${userId}`;

    const existingClasses = localQueue.getCachedEntity<{ classes: ClassItem[] }>(classesKey, userId);
    if (existingClasses && Array.isArray(existingClasses.classes) && existingClasses.classes.length > 0) return;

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
        studentCount: 6,
        completionRate: 83,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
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
        studentCount: 5,
        completionRate: 80,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const demoStudents: Student[] = [
      { id: 'std_demo_1', userId, classId: class1Id, name: 'Aarav Sharma', rollNumber: '01', notes: 'Consistently completes work', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_2', userId, classId: class1Id, name: 'Riya Patel', rollNumber: '02', notes: 'Neat notebook index', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_3', userId, classId: class1Id, name: 'Vivaan Mehta', rollNumber: '03', notes: 'Formulas missing', lastCheckingStatus: 'INCOMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_4', userId, classId: class1Id, name: 'Ananya Verma', rollNumber: '04', notes: 'Well organized work', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_5', userId, classId: class1Id, name: 'Rohan Gupta', rollNumber: '05', notes: 'Pending unit corrections', lastCheckingStatus: 'NOT_SUBMITTED', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_6', userId, classId: class1Id, name: 'Ishita Sen', rollNumber: '06', notes: 'Good diagrams', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },

      { id: 'std_demo_7', userId, classId: class2Id, name: 'Aditya Nair', rollNumber: '01', notes: 'All sets complete', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_8', userId, classId: class2Id, name: 'Pooja Iyer', rollNumber: '02', notes: 'Neat diagrams', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_9', userId, classId: class2Id, name: 'Kabir Das', rollNumber: '03', notes: 'Ex 5.2 missing', lastCheckingStatus: 'INCOMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_10', userId, classId: class2Id, name: 'Sneha Kulkarni', rollNumber: '04', notes: 'Checked', lastCheckingStatus: 'COMPLETE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'std_demo_11', userId, classId: class2Id, name: 'Tanmay Joshi', rollNumber: '05', notes: 'Absent last Friday', lastCheckingStatus: 'ABSENT', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    ];

    const demoSession: CheckingSession = {
      id: 'sess_demo_1',
      userId,
      classId: class1Id,
      className: 'Class 9-A',
      subject: 'Science',
      date: new Date().toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }),
      title: 'Class 9-A • Science Checking',
      totalStudents: 6,
      completeCount: 4,
      incompleteCount: 1,
      notSubmittedCount: 1,
      absentCount: 0,
      percentage: 67,
      records: [
        { studentName: 'Aarav Sharma', rollNumber: '01', status: 'COMPLETE', remarks: 'Good work' },
        { studentName: 'Riya Patel', rollNumber: '02', status: 'COMPLETE', remarks: 'Neat notebook' },
        { studentName: 'Vivaan Mehta', rollNumber: '03', status: 'INCOMPLETE', remarks: 'Formulas missing' },
        { studentName: 'Ananya Verma', rollNumber: '04', status: 'COMPLETE', remarks: 'Well organized' },
        { studentName: 'Rohan Gupta', rollNumber: '05', status: 'NOT_SUBMITTED', remarks: 'Pending corrections' },
        { studentName: 'Ishita Sen', rollNumber: '06', status: 'COMPLETE', remarks: 'Good diagrams' },
      ],
      createdAt: new Date().toISOString(),
    };

    localQueue.setCachedEntity(classesKey, { classes: demoClasses }, userId);
    localQueue.setCachedEntity(studentsKey, { students: demoStudents }, userId);
    localQueue.setCachedEntity(`students_${class1Id}_${userId}`, { students: demoStudents.filter((s) => s.classId === class1Id) }, userId);
    localQueue.setCachedEntity(`students_${class2Id}_${userId}`, { students: demoStudents.filter((s) => s.classId === class2Id) }, userId);
    localQueue.setCachedEntity(sessionsKey, { sessions: [demoSession] }, userId);
  },

  async resetSeedData(userId?: string): Promise<void> {
    const uid = getValidUserId(userId);
    try {
      // Delete existing user classes, students, and sessions
      const [classesSnap, studentsSnap, sessionsSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'students'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'checkingSessions'), where('userId', '==', uid))),
      ]);

      const deleteBatch = writeBatch(db);
      classesSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
      studentsSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
      sessionsSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
      await deleteBatch.commit();

      // Seed fresh default data
      await this.seedStarterDataForNewTeacher(uid, auth.currentUser?.displayName || 'Teacher');
    } catch (err) {
      console.error('Error resetting seed data:', err);
      throw err;
    }
  },
};
