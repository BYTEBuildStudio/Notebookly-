import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { firebaseSync } from '../services/firebaseSync';
import { getCurrentAcademicYear, getAcademicYearOptions } from '../utils/academicYear';

export const AddClass: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const academicYearOptions = getAcademicYearOptions();

  const [name, setName] = useState('');
  const [section, setSection] = useState('A');
  const [subject, setSubject] = useState('');
  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear());
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Class name is required (e.g. Class 9).';
    if (!subject.trim()) errs.subject = 'Subject is required (e.g. Science).';
    if (!academicYear.trim()) errs.academicYear = 'Academic year is required.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const fullClassName = section.trim() ? `${name.trim()}-${section.trim().toUpperCase()}` : name.trim();
      const res = await firebaseSync.createClass(
        {
          name: fullClassName,
          section: section.trim().toUpperCase(),
          subject: subject.trim(),
          academicYear: academicYear.trim(),
          description: description.trim(),
        },
        user?.id
      );

      showToast(`Class "${res.classItem.name}" created successfully!`, 'success');
      navigate(`/classes/${res.classItem.id}`);
    } catch (err: any) {
      showToast(err.message || 'Failed to create class', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar title="Add Class" showBack />

      <div className="p-4 sm:p-6 lg:p-8 max-w-xl mx-auto w-full">
        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-3">
              Class Information
            </h2>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Input
                  label="Class Name"
                  placeholder="e.g. Class 9"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  error={errors.name}
                  required
                />
              </div>
              <div>
                <Input
                  label="Section"
                  placeholder="e.g. A"
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                />
              </div>
            </div>

            <Input
              label="Subject"
              placeholder="e.g. Science, Mathematics, English"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              error={errors.subject}
              required
            />

            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Academic Year
              </label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {academicYearOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Description (Optional)
              </label>
              <textarea
                placeholder="Enter description or special notes for this class..."
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm p-3.5 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => navigate('/classes')}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={loading}
                className="px-6"
              >
                Create Class
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
};
