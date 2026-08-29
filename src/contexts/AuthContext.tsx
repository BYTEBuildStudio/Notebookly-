import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { api } from '../services/api';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => void;
  updateUser: (updated: Partial<UserProfile>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('notebookly_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function initAuth() {
      try {
        const storedToken = localStorage.getItem('notebookly_token');
        if (storedToken) {
          setToken(storedToken);
          const res = await api.getMe();
          setUser(res.user);
        } else {
          // Pre-populate default Anita Sharma session for seamless initial load
          const res = await api.getMe();
          setUser(res.user);
          setToken(res.user.id);
          localStorage.setItem('notebookly_token', res.user.id);
        }
      } catch (err) {
        console.error('Failed to restore session:', err);
      } finally {
        setLoading(false);
      }
    }

    initAuth();
  }, []);

  const signIn = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setUser(res.user);
    setToken(res.token);
    localStorage.setItem('notebookly_token', res.token);
  };

  const signUp = async (name: string, email: string, password: string) => {
    const res = await api.register({ name, email, password });
    setUser(res.user);
    setToken(res.token);
    localStorage.setItem('notebookly_token', res.token);
  };

  const signInWithGoogle = async () => {
    const res = await api.googleLogin();
    setUser(res.user);
    setToken(res.token);
    localStorage.setItem('notebookly_token', res.token);
  };

  const signOut = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('notebookly_token');
  };

  const updateUser = (updated: Partial<UserProfile>) => {
    if (user) {
      setUser({ ...user, ...updated });
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
        updateUser,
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
