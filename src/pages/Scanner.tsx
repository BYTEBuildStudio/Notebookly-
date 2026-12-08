import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Camera,
  Upload,
  Sparkles,
  Check,
  Plus,
  Trash2,
  AlertCircle,
  BookOpen,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export const Scanner: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetClassParam = searchParams.get('targetClassId') || '';
  const { user } = useAuth();
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState(targetClassParam);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);

  // Scanned students table
  const [detectedStudents, setDetectedStudents] = useState<
    Array<{ id: string; rollNumber: string; name: string }>
  >([]);

  useEffect(() => {
    async function load() {
      try {
        const res = await firebaseSync.getClasses(user?.id);
        setClasses(res.classes);
        if (!selectedClassId && res.classes.length > 0) {
          setSelectedClassId(res.classes[0].id);
        }
      } catch (err) {
        console.error('Failed to load classes', err);
      }
    }
    load();
  }, [user?.id]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const result = uploadEvent.target?.result as string;
      setImagePreview(result);
      // Automatically trigger OCR scan
      runOCR(result);
    };
    reader.readAsDataURL(file);
  };

  const handleUseSampleRegister = () => {
    // Render a crisp raster PNG register via canvas so Gemini Vision receives a valid image/png base64 payload
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 460;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('Class Attendance Register - Class 9-A', 36, 56);

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(36, 76);
      ctx.lineTo(684, 76);
      ctx.stroke();

      const sampleRows = [
        '01. Aarav Sharma - Complete',
        '02. Riya Patel - Neat notes',
        '03. Vivaan Mehta - Incomplete',
        '04. Ananya Verma - Good work',
        '05. Rohan Gupta - Pending',
        '06. Ishita Sen - Complete',
      ];
      ctx.fillStyle = '#1e293b';
      ctx.font = '18px sans-serif';
      sampleRows.forEach((row, index) => {
        ctx.fillText(row, 48, 126 + index * 50);
      });

      const samplePng = canvas.toDataURL('image/png');
      setImagePreview(samplePng);
      runOCR(samplePng);
    } else {
      showToast('Unable to generate sample register preview in this browser.', 'error');
    }
  };

  const runOCR = async (imageBase64: string) => {
    setScanning(true);
    try {
      const res = await firebaseSync.scanRegisterOCR(imageBase64);
      setDetectedStudents(
        res.detectedStudents.map((s, idx) => ({
          id: `scanned-${idx}-${Date.now()}`,
          rollNumber: s.rollNumber,
          name: s.name,
        }))
      );
      showToast(`Detected ${res.detectedStudents.length} students from document!`, 'success');
    } catch (err: any) {
      showToast(err.message || 'OCR processing failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleAddRow = () => {
    const nextRoll = (detectedStudents.length + 1).toString().padStart(2, '0');
    setDetectedStudents([
      ...detectedStudents,
      { id: `custom-${Date.now()}`, rollNumber: nextRoll, name: '' },
    ]);
  };

  const handleUpdateStudent = (index: number, field: 'name' | 'rollNumber', val: string) => {
    const updated = [...detectedStudents];
    updated[index][field] = val;
    setDetectedStudents(updated);
  };

  const handleRemoveRow = (index: number) => {
    const updated = detectedStudents.filter((_, i) => i !== index);
    setDetectedStudents(updated);
  };

  const handleImport = async () => {
    if (!selectedClassId) {
      showToast('Please select a target class', 'error');
      return;
    }
    const validStudents = detectedStudents.filter((s) => s.name.trim().length > 0);
    if (validStudents.length === 0) {
      showToast('No valid students to import. Please check names.', 'error');
      return;
    }

    setImporting(true);
    try {
      await firebaseSync.createBulkStudents(
        selectedClassId,
        validStudents.map((st) => ({
          name: st.name.trim(),
          rollNumber: st.rollNumber.trim(),
        })),
        user?.id
      );
      showToast(`Imported ${validStudents.length} students successfully!`, 'success');
      navigate(`/classes/${selectedClassId}`);
    } catch (err: any) {
      showToast(err.message || 'Failed to import students', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar title="Smart Register Scanner" showBack />

      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6">
        <div>
          <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            Attendance Register Scanner
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Capture or upload a photo of your paper register or roster sheet to auto-extract student names and roll numbers.
          </p>
        </div>

        {/* Step 1: Select Target Class */}
        <Card padding="md" className="space-y-3">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
            1. Target Class for Import
          </label>
          <div className="flex items-center gap-3">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs sm:text-sm p-3 outline-none font-semibold focus:ring-2 focus:ring-blue-500/20"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.subject})
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/classes/add')}
            >
              + New Class
            </Button>
          </div>
        </Card>

        {/* Step 2: Upload / Capture */}
        <Card padding="md" className="space-y-4">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
            2. Upload Register Photo
          </label>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />

          {!imagePreview ? (
            <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center flex flex-col items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                <Camera className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Upload or Take Photo of Register
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4">
                Position paper register flat with good lighting for highest extraction accuracy.
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Upload className="w-4 h-4" />}
                >
                  Choose File / Photo
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleUseSampleRegister}
                  leftIcon={<Sparkles className="w-4 h-4" />}
                >
                  Use Sample Register
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-48 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <img
                  src={imagePreview}
                  alt="Register preview"
                  className="max-h-48 object-contain w-full"
                />
                {scanning && (
                  <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs flex flex-col items-center justify-center text-white">
                    <RefreshCw className="w-8 h-8 animate-spin text-blue-400 mb-2" />
                    <p className="text-xs font-bold">Scanning register text with OCR...</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setImagePreview(null);
                    setDetectedStudents([]);
                  }}
                >
                  Clear Photo
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => runOCR(imagePreview)}
                  loading={scanning}
                  leftIcon={<Sparkles className="w-4 h-4" />}
                >
                  Re-Scan
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Step 3: Review & Edit Detected Students */}
        {detectedStudents.length > 0 && (
          <Card padding="md" className="space-y-4 animate-in fade-in duration-300">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  3. Review Detected Students ({detectedStudents.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Verify or correct any misspelled names before importing.
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={handleAddRow} leftIcon={<Plus className="w-4 h-4" />}>
                Add Row
              </Button>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {detectedStudents.map((st, idx) => (
                <div
                  key={st.id}
                  className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800"
                >
                  <input
                    type="text"
                    value={st.rollNumber}
                    onChange={(e) => handleUpdateStudent(idx, 'rollNumber', e.target.value)}
                    className="w-14 text-center rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none"
                    placeholder="Roll"
                  />
                  <input
                    type="text"
                    value={st.name}
                    onChange={(e) => handleUpdateStudent(idx, 'name', e.target.value)}
                    className="flex-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none"
                    placeholder="Student Name"
                  />
                  <button
                    onClick={() => handleRemoveRow(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="primary"
                size="lg"
                onClick={handleImport}
                loading={importing}
                className="w-full"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Import {detectedStudents.length} Students to Class
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
