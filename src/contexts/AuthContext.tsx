import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile as updateFbProfile,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { UserProfile } from '../types';
import { auth, googleProvider, APP_DOMAIN } from '../lib/firebase';
import { firebaseSync } from '../services/firebaseSync';
import { localQueue } from '../services/localQueue';
import { sessionRecovery } from '../services/sessionRecovery';
import { getCurrentAcademicYear } from '../utils/academicYear';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  firebaseUser: FirebaseUser | null;
  domain: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  sendPasswordReset: (email: string) => Promise<void>;
  updateUser: (updated: Partial<UserProfile>) => void;
  updateProfile: (updated: Partial<UserProfile>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Prevent concurrent duplicate initialization race conditions between signUp and onAuthStateChanged
  const isInitializingRef = useRef<boolean>(false);
  const currentInitUidRef = useRef<string | null>(null);

  // Check for redirect result on app launch (e.g. mobile browsers / PWA)
  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          // Redirect sign-in completed successfully
        }
      })
      .catch((err) => {
        console.warn('Redirect sign-in notice:', err?.message || err);
      });
  }, []);

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);

      if (fbUser) {
        const userId = fbUser.uid;
        setToken(userId);

        // If signup is currently running in-flight for this user, let signup finish its work
        if (isInitializingRef.current && currentInitUidRef.current === userId) {
          setLoading(false);
          return;
        }

        try {
          isInitializingRef.current = true;
          currentInitUidRef.current = userId;

          // Attempt to load teacher profile from Firestore
          const remoteProfile = await firebaseSync.getUserProfile(userId);
          if (remoteProfile) {
            setUser(remoteProfile);
          } else {
            // New user without profile (e.g. initial Google Sign-In)
            const initialProfile: UserProfile = {
              id: userId,
              name: fbUser.displayName || 'Teacher',
              email: fbUser.email || 'teacher@school.com',
              avatarUrl: fbUser.photoURL || undefined,
              school: 'Delhi Public School',
              schoolName: 'Delhi Public School',
              subjects: ['Science', 'Mathematics'],
              academicYear: getCurrentAcademicYear(),
              domain: APP_DOMAIN,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            await firebaseSync.saveUserProfile(initialProfile);
            setUser(initialProfile);

            // Seed starter classroom once idempotently
            await firebaseSync.seedStarterDataForNewTeacher(userId, initialProfile.name);
          }
        } catch (err: any) {
          console.warn('Profile sync fallback:', err?.message || err);
          const fallbackProfile: UserProfile = {
            id: userId,
            name: fbUser.displayName || 'Teacher',
            email: fbUser.email || 'teacher@school.com',
            domain: APP_DOMAIN,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          setUser(fallbackProfile);
        } finally {
          isInitializingRef.current = false;
          currentInitUidRef.current = null;
        }
      } else {
        // If not in synthetic demo mode, clear state
        setUser((prev) => (prev?.isDemoMode ? prev : null));
        setToken((prev) => (prev === 'synthetic-demo-token' ? prev : null));
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    // Exit demo mode if active
    if (user?.isDemoMode) {
      exitDemoMode();
    }
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUp = async (name: string, email: string, password: string) => {
    // Exit demo mode if active
    if (user?.isDemoMode) {
      exitDemoMode();
    }

    isInitializingRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const userId = cred.user.uid;
      currentInitUidRef.current = userId;

      try {
        await updateFbProfile(cred.user, { displayName: name });
      } catch {
        // Non-fatal if display name update fails
      }

      const newProfile: UserProfile = {
        id: userId,
        name: name.trim() || 'Teacher',
        email: email.trim() || cred.user.email || 'teacher@school.com',
        school: 'Delhi Public School',
        schoolName: 'Delhi Public School',
        subjects: ['Science', 'Mathematics'],
        academicYear: getCurrentAcademicYear(),
        domain: APP_DOMAIN,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await firebaseSync.saveUserProfile(newProfile);
      await firebaseSync.seedStarterDataForNewTeacher(userId, newProfile.name);

      setUser(newProfile);
      setToken(userId);
    } finally {
      isInitializingRef.current = false;
      currentInitUidRef.current = null;
    }
  };

  const signInWithGoogle = async () => {
    if (user?.isDemoMode) {
      exitDemoMode();
    }

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (popupErr: any) {
      const isPopupBlocked =
        popupErr.code === 'auth/popup-blocked' ||
        popupErr.code === 'auth/cancelled-popup-request' ||
        popupErr.code === 'auth/operation-not-supported-in-this-environment' ||
        popupErr.message?.includes('popup');

      if (isPopupBlocked) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw popupErr;
    }
  };

  const enterDemoMode = () => {
    const demoId = 'synthetic-demo-teacher';
    const demoProfile: UserProfile = {
      id: demoId,
      name: 'Demo Teacher (Preview)',
      email: 'preview.teacher@demo.local',
      school: 'Demo Public Academy',
      schoolName: 'Demo Public Academy',
      subjects: ['Science', 'Mathematics'],
      academicYear: getCurrentAcademicYear(),
      domain: APP_DOMAIN,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDemoMode: true,
    };

    firebaseSync.seedSyntheticDemoDataIfEmpty(demoId);
    setUser(demoProfile);
    setToken('synthetic-demo-token');
    setLoading(false);
  };

  const exitDemoMode = () => {
    localQueue.clearUserCache('synthetic-demo-teacher');
    sessionRecovery.clearAllUserDrafts('synthetic-demo-teacher');
    setUser(null);
    setToken(null);
  };

  const signOut = async () => {
    const activeUserId = user?.id;

    // Secure cache and draft isolation on sign-out
    if (activeUserId) {
      localQueue.clearUserCache(activeUserId);
      sessionRecovery.clearAllUserDrafts(activeUserId);
    }

    if (user?.isDemoMode) {
      exitDemoMode();
      return;
    }

    try {
      await fbSignOut(auth);
    } finally {
      setUser(null);
      setToken(null);
      setFirebaseUser(null);
    }
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const updateUser = (updated: Partial<UserProfile>) => {
    if (user) {
      const merged = { ...user, ...updated, domain: APP_DOMAIN };
      setUser(merged);
    }
  };

  const updateProfile = async (updated: Partial<UserProfile>) => {
    if (user) {
      const merged = { ...user, ...updated, domain: APP_DOMAIN };
      setUser(merged);
      if (!user.isDemoMode) {
        await firebaseSync.saveUserProfile(merged);
      }
    }
  };

  const isDemo = !!user?.isDemoMode;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: isDemo || !!firebaseUser || !!user,
        isDemoMode: isDemo,
        firebaseUser,
        domain: APP_DOMAIN,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
        enterDemoMode,
        exitDemoMode,
        sendPasswordReset,
        updateUser,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
