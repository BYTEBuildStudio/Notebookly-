import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  School,
  BookOpen,
  Calendar,
  LogOut,
  Save,
  RotateCcw,
  CheckCircle,
  Shield,
  Download,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { firebaseSync } from '../services/firebaseSync';
import { getCurrentAcademicYear, getAcademicYearOptions } from '../utils/academicYear';

export const Profile: React.FC = () => {
  const navigate = useNavigate();
  const { user, updateProfile, signOut } = useAuth();
  const { showToast } = useToast();
  const academicYearOptions = getAcademicYearOptions();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [school, setSchool] = useState(user?.school || user?.schoolName || '');
  const [subjects, setSubjects] = useState(user?.subjects?.join(', ') || '');
  const [academicYear, setAcademicYear] = useState(user?.academicYear || getCurrentAcademicYear());

  const [saving, setSaving] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);

  React.useEffect(() => {
    if (user) {
      if (user.name) setName(user.name);
      if (user.email) setEmail(user.email);
      if (user.school || user.schoolName) setSchool(user.school || user.schoolName || '');
      if (user.subjects?.length) setSubjects(user.subjects.join(', '));
      if (user.academicYear) setAcademicYear(user.academicYear);
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      showToast('Full name is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const cleanSchool = school.trim();
      await updateProfile({
        name: cleanName,
        email: user?.email || email.trim(),
        school: cleanSchool,
        schoolName: cleanSchool,
        subjects: subjects.split(',').map((s) => s.trim()).filter(Boolean),
        academicYear,
      });
      showToast('Profile updated successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetData = async () => {
    setResetting(true);
    try {
      await firebaseSync.resetSeedData(user?.id);
      showToast('Workspace reset to clean starter data', 'success');
      navigate('/dashboard');
    } catch (err: any) {
      showToast(err.message || 'Reset failed', 'error');
    } finally {
      setResetting(false);
      setShowResetConfirm(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar title="Teacher Profile" />

      <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto w-full space-y-6">
        {/* Header Profile Card matching mockup */}
        <Card padding="lg" className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 text-2xl font-black flex items-center justify-center ring-4 ring-blue-500/20 shadow-xs mb-3">
            {name
              .split(' ')
              .filter(Boolean)
              .map((n) => n[0])
              .join('')
              .substring(0, 2)
              .toUpperCase() || 'T'}
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-slate-100">{name || 'Teacher'}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{email}</p>
          {school.trim() && (
            <div className="mt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                <School className="w-3.5 h-3.5" />
                {school}
              </span>
            </div>
          )}
        </Card>

        {/* Profile Edit Form */}
        <Card padding="lg">
          <form onSubmit={handleSave} className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-3">
              Teacher Information
            </h3>

            <Input
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              leftIcon={<User className="w-4 h-4" />}
              required
            />

            <Input
              label="Email Address (Managed by Account Sign-In)"
              type="email"
              value={email}
              readOnly
              disabled
              leftIcon={<Mail className="w-4 h-4" />}
            />

            <Input
              label="School / Institution"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              leftIcon={<School className="w-4 h-4" />}
            />

            <Input
              label="Subjects Taught (comma-separated)"
              value={subjects}
              onChange={(e) => setSubjects(e.target.value)}
              leftIcon={<BookOpen className="w-4 h-4" />}
            />

            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Academic Year
              </label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm px-3.5 py-2.5 outline-none font-semibold focus:ring-2 focus:ring-blue-500/20"
              >
                {academicYearOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={saving}
              className="w-full mt-2"
              rightIcon={<Save className="w-4 h-4" />}
            >
              Save Profile Changes
            </Button>
          </form>
        </Card>

        {/* Account & Data Management Actions */}
        <Card padding="md" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
            Account Management
          </h3>

          <div className="flex flex-col gap-2">
            <button
              onClick={() => setShowResetConfirm(true)}
              className="w-full p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100/60 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-4 h-4 text-amber-600" />
                <span>Reset Demo / Seed Data</span>
              </div>
              <span className="text-[10px] text-amber-700 dark:text-amber-400">Restore V1 Defaults</span>
            </button>

            <button
              onClick={async () => {
                await signOut();
                navigate('/welcome', { replace: true });
              }}
              className="w-full p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100/60 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <LogOut className="w-4 h-4 text-rose-600" />
                <span>Sign Out</span>
              </div>
              <span className="text-[10px] text-rose-600">End Session</span>
            </button>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        isOpen={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        onConfirm={handleResetData}
        title="Reset All Data?"
        message="This will reset classes, students, and checking history to the default mock dataset."
        confirmText="Reset to Seed Data"
        danger
        loading={resetting}
      />
    </div>
  );
};
