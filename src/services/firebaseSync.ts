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
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth, APP_DOMAIN, OperationType, handleFirestoreError } from '../lib/firebase';
import { ClassItem, Student, CheckingSession, UserProfile } from '../types';

export const firebaseSync = {
  // Domain reference
  domain: APP_DOMAIN,

  // User Profile
  async saveUserProfile(user: Partial<UserProfile> & { id: string; email: string; name: string }) {
    try {
      const userRef = doc(db, 'users', user.id);
      const dataToSave = {
        id: user.id,
        name: user.name,
        email: user.email,
        school: user.school || user.schoolName || '',
        subjects: user.subjects || [],
        academicYear: user.academicYear || '2025 - 2026',
        domain: APP_DOMAIN,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(userRef, dataToSave, { merge: true });
      return dataToSave;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.id}`);
    }
  },

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      const userRef = doc(db, 'users', userId);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        return snap.data() as UserProfile;
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${userId}`);
    }
  },

  // Classes
  async getClasses(userId: string): Promise<ClassItem[]> {
    try {
      const q = query(collection(db, 'classes'), where('userId', '==', userId));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as ClassItem);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'classes');
    }
  },

  async saveClass(classItem: ClassItem) {
    try {
      const classRef = doc(db, 'classes', classItem.id);
      await setDoc(classRef, {
        ...classItem,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return classItem;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `classes/${classItem.id}`);
    }
  },

  async deleteClass(classId: string) {
    try {
      const classRef = doc(db, 'classes', classId);
      await deleteDoc(classRef);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
    }
  },

  // Students
  async getStudents(userId: string, classId?: string): Promise<Student[]> {
    try {
      let q = query(collection(db, 'students'), where('userId', '==', userId));
      if (classId) {
        q = query(collection(db, 'students'), where('userId', '==', userId), where('classId', '==', classId));
      }
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as Student);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
  },

  async saveStudent(student: Student) {
    try {
      const studentRef = doc(db, 'students', student.id);
      await setDoc(studentRef, {
        ...student,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return student;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `students/${student.id}`);
    }
  },

  async deleteStudent(studentId: string) {
    try {
      const studentRef = doc(db, 'students', studentId);
      await deleteDoc(studentRef);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
    }
  },

  // Checking Sessions
  async getSessions(userId: string, classId?: string): Promise<CheckingSession[]> {
    try {
      let q = query(collection(db, 'checkingSessions'), where('userId', '==', userId));
      if (classId) {
        q = query(collection(db, 'checkingSessions'), where('userId', '==', userId), where('classId', '==', classId));
      }
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as CheckingSession);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'checkingSessions');
    }
  },

  async saveSession(session: CheckingSession) {
    try {
      const sessRef = doc(db, 'checkingSessions', session.id);
      await setDoc(sessRef, {
        ...session,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return session;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `checkingSessions/${session.id}`);
    }
  },
};
