import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, UserPlus } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export const AddStudent: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialClassId = searchParams.get('classId') || '';
  const { user } = useAuth();
  const { showToast } = useToast();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classId, setClassId] = useState(initialClassId);
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    async function loadClasses() {
      try {
        const res = await firebaseSync.getClasses(user?.id);
        setClasses(res.classes);
        if (!classId && res.classes.length > 0) {
          setClassId(res.classes[0].id);
        }
      } catch (err) {
        console.error('Failed to load classes', err);
      }
    }
    loadClasses();
  }, [user?.id]);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Student name is required.';
    if (!rollNumber.trim()) errs.rollNumber = 'Roll number is required.';
    if (!classId) errs.classId = 'Please select a class.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await firebaseSync.createStudent(
        {
          name: name.trim(),
          rollNumber: rollNumber.trim(),
          classId,
          notes: notes.trim(),
        },
        user?.id
      );
      showToast(`Student "${res.student.name}" added successfully!`, 'success');
      navigate(`/classes/${classId}`);
    } catch (err: any) {
      showToast(err.message || 'Failed to add student', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar title="Add Student" showBack />

      <div className="p-4 sm:p-6 lg:p-8 max-w-xl mx-auto w-full">
        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-3">
              Student Information
            </h2>

            <Input
              label="Student Name"
              placeholder="e.g. Aarav Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              required
            />

            <Input
              label="Roll Number"
              placeholder="e.g. 01, 02, 15"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              error={errors.rollNumber}
              required
            />

            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Class
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.subject})
                  </option>
                ))}
              </select>
              {errors.classId && (
                <p className="text-xs text-rose-500 font-medium">{errors.classId}</p>
              )}
            </div>

            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Additional Notes (Optional)
              </label>
              <textarea
                placeholder="Enter any student notes, handwriting feedback, or remarks..."
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm p-3.5 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
              />
            </div>

            <div className="pt-3 space-y-2.5">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={loading}
                className="w-full"
                rightIcon={<UserPlus className="w-4 h-4" />}
              >
                Save Student
              </Button>

              <button
                type="button"
                onClick={() =>
                  navigate(classId ? `/scanner?targetClassId=${classId}` : '/scanner')
                }
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
              >
                <Camera className="w-4 h-4 text-blue-500" />
                <span>Import from Register</span>
              </button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
};
