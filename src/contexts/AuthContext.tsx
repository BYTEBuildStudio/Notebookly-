import React, { createContext, useContext, useState, useEffect } from 'react';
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
import { getCurrentAcademicYear } from '../utils/academicYear';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  firebaseUser: FirebaseUser | null;
  domain: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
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

  // Check for redirect result on app launch (e.g. mobile browsers / PWA)
  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          // Redirect sign-in completed
        }
      })
      .catch(() => {
        // Redirect sign-in caught
      });
  }, []);

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        const userId = fbUser.uid;
        setToken(userId);

        try {
          // Attempt to load teacher profile from Firestore
          const remoteProfile = await firebaseSync.getUserProfile(userId);
          if (remoteProfile) {
            setUser(remoteProfile);
          } else {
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

            // Seed starter classroom for instant testing if new account
            await firebaseSync.seedStarterDataForNewTeacher(userId, initialProfile.name);
          }
        } catch {
          const fallbackProfile: UserProfile = {
            id: userId,
            name: fbUser.displayName || 'Teacher',
            email: fbUser.email || 'teacher@school.com',
            domain: APP_DOMAIN,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          setUser(fallbackProfile);
        }
      } else {
        setUser(null);
        setToken(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUp = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const userId = cred.user.uid;
    try {
      await updateFbProfile(cred.user, { displayName: name });
    } catch {
      // non-fatal
    }
    const newProfile: UserProfile = {
      id: userId,
      name: name || 'Teacher',
      email: email || cred.user.email || 'teacher@school.com',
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
  };

  const signInWithGoogle = async () => {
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

  const signOut = async () => {
    await fbSignOut(auth);
    setUser(null);
    setToken(null);
    setFirebaseUser(null);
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
      await firebaseSync.saveUserProfile(merged);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!firebaseUser || !!user,
        firebaseUser,
        domain: APP_DOMAIN,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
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
