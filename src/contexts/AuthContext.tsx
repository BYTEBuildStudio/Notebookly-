import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { UserProfile } from '../types';
import { api } from '../services/api';
import { auth, googleProvider, APP_DOMAIN } from '../lib/firebase';
import { firebaseSync } from '../services/firebaseSync';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  firebaseUser: FirebaseUser | null;
  domain: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => void;
  updateUser: (updated: Partial<UserProfile>) => void;
  updateProfile: (updated: Partial<UserProfile>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('notebookly_token'));
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        const userId = fbUser.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
        const defaultProfile: UserProfile = {
          id: userId,
          name: fbUser.displayName || 'Teacher',
          email: fbUser.email || 'teacher@school.com',
          avatarUrl: fbUser.photoURL || undefined,
          school: 'Delhi Public School',
          schoolName: 'Delhi Public School',
          subjects: ['Science', 'Mathematics'],
          academicYear: '2025 - 2026',
          domain: APP_DOMAIN,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        try {
          // Attempt to load profile from Firestore
          const remoteProfile = await firebaseSync.getUserProfile(userId);
          if (remoteProfile) {
            setUser(remoteProfile);
          } else {
            await firebaseSync.saveUserProfile(defaultProfile);
            setUser(defaultProfile);
          }
        } catch {
          setUser(defaultProfile);
        }

        setToken(userId);
        localStorage.setItem('notebookly_token', userId);
      } else {
        // If not logged into Firebase, check local session or seed teacher
        const storedToken = localStorage.getItem('notebookly_token');
        try {
          const res = await api.getMe();
          setUser({ ...res.user, domain: APP_DOMAIN });
          if (!storedToken) {
            setToken(res.user.id);
            localStorage.setItem('notebookly_token', res.user.id);
          }
        } catch (err) {
          console.error('Session init error:', err);
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      // First try Firebase Auth
      await signInWithEmailAndPassword(auth, email, password);
    } catch (fbErr: any) {
      console.warn('Firebase Email Auth fallback to API backend:', fbErr?.message);
      const res = await api.login({ email, password });
      setUser({ ...res.user, domain: APP_DOMAIN });
      setToken(res.token);
      localStorage.setItem('notebookly_token', res.token);
    }
  };

  const signUp = async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const userId = cred.user.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
      const newProfile: UserProfile = {
        id: userId,
        name,
        email,
        school: '',
        schoolName: '',
        subjects: [],
        academicYear: '2025 - 2026',
        domain: APP_DOMAIN,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await firebaseSync.saveUserProfile(newProfile);
      setUser(newProfile);
      setToken(userId);
      localStorage.setItem('notebookly_token', userId);
    } catch (fbErr: any) {
      console.warn('Firebase SignUp fallback to API backend:', fbErr?.message);
      const res = await api.register({ name, email, password });
      setUser({ ...res.user, domain: APP_DOMAIN });
      setToken(res.token);
      localStorage.setItem('notebookly_token', res.token);
    }
  };

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (fbErr: any) {
      console.warn('Firebase Google Auth popup fallback to demo:', fbErr?.message);
      const res = await api.googleLogin();
      setUser({ ...res.user, domain: APP_DOMAIN });
      setToken(res.token);
      localStorage.setItem('notebookly_token', res.token);
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
    } catch {
      // ignore
    }
    setUser(null);
    setToken(null);
    setFirebaseUser(null);
    localStorage.removeItem('notebookly_token');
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
      try {
        await firebaseSync.saveUserProfile(merged as any);
      } catch {
        // ignore
      }
      try {
        await api.updateProfile(updated);
      } catch {
        // ignore
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        firebaseUser,
        domain: APP_DOMAIN,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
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
