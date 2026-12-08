import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { NetworkProvider } from './contexts/NetworkContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';

import { AppLayout } from './components/layout/AppLayout';
import { SplashScreen } from './components/common/SplashScreen';
import { ErrorBoundary } from './components/common/ErrorBoundary';

import { Welcome } from './pages/Welcome';
import { SignIn } from './pages/SignIn';
import { CreateAccount } from './pages/CreateAccount';
import { ForgotPassword } from './pages/ForgotPassword';

import { Dashboard } from './pages/Dashboard';
import { ClassesList } from './pages/ClassesList';
import { ClassDetail } from './pages/ClassDetail';
import { AddClass } from './pages/AddClass';
import { StudentsList } from './pages/StudentsList';
import { StudentProfile } from './pages/StudentProfile';
import { AddStudent } from './pages/AddStudent';

import { SelectClassForChecking } from './pages/SelectClassForChecking';
import { ActiveCheckingSession } from './pages/ActiveCheckingSession';
import { QuickCheckingList } from './pages/QuickCheckingList';
import { CheckingSummary } from './pages/CheckingSummary';

import { History } from './pages/History';
import { Reports } from './pages/Reports';
import { Scanner } from './pages/Scanner';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { Offline } from './pages/Offline';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <SplashScreen />
          <NetworkProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  {/* Public Auth Routes */}
                  <Route path="/welcome" element={<Welcome />} />
                  <Route path="/sign-in" element={<SignIn />} />
                  <Route path="/login" element={<Navigate to="/sign-in" replace />} />
                  <Route path="/create-account" element={<CreateAccount />} />
                  <Route path="/register" element={<Navigate to="/create-account" replace />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/offline" element={<Offline />} />

                  {/* Protected Application Routes with Shell */}
                  <Route
                    path="/"
                    element={
                      <ProtectedRoute>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<Navigate to="/dashboard" replace />} />
                    <Route path="dashboard" element={<Dashboard />} />

                    {/* Classes */}
                    <Route path="classes" element={<ClassesList />} />
                    <Route path="classes/add" element={<AddClass />} />
                    <Route path="classes/:id" element={<ClassDetail />} />

                    {/* Students */}
                    <Route path="students" element={<StudentsList />} />
                    <Route path="students/add" element={<AddStudent />} />
                    <Route path="students/:id" element={<StudentProfile />} />

                    {/* Checking Flow */}
                    <Route path="check/select" element={<SelectClassForChecking />} />
                    <Route path="check/session/:classId" element={<ActiveCheckingSession />} />
                    <Route path="check/quick/:classId" element={<QuickCheckingList />} />
                    <Route path="check/summary/:sessionId" element={<CheckingSummary />} />

                    {/* Features */}
                    <Route path="scanner" element={<Scanner />} />
                    <Route path="history" element={<History />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="settings" element={<Settings />} />
                  </Route>

                  {/* Catch-all redirect */}
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </BrowserRouter>
            </AuthProvider>
          </NetworkProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
