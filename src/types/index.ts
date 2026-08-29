export type CheckingStatus = 'COMPLETE' | 'INCOMPLETE' | 'NOT_SUBMITTED' | 'ABSENT';

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  notifications: {
    push: boolean;
    email: boolean;
    reminders: boolean;
  };
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  school?: string;
  schoolName?: string;
  subjectSpecialization?: string;
  subjects?: string[];
  academicYear?: string;
  domain?: string;
  createdAt: string;
  updatedAt: string;
  preferences?: UserPreferences;
}

export interface ClassItem {
  id: string;
  userId: string;
  name: string; // e.g. "Class 9-A"
  section: string; // e.g. "A"
  subject: string; // e.g. "Science"
  academicYear: string; // e.g. "2025 - 2026"
  description?: string;
  status: 'active' | 'pending' | 'archived';
  studentCount?: number;
  checkedPercentage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  userId: string;
  classId: string;
  name: string;
  rollNumber: string; // e.g. "01"
  notes?: string;
  lastCheckingStatus?: CheckingStatus;
  lastCheckingDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentCheckingRecord {
  studentId: string;
  studentName: string;
  rollNumber: string;
  status: CheckingStatus;
  notes?: string;
}

export interface CheckingSession {
  id: string;
  userId: string;
  classId: string;
  className: string;
  subject: string;
  date: string; // ISO or formatted date
  title?: string; // e.g. "Chapter 4 Science Notes Checking"
  totalStudents: number;
  completeCount: number;
  incompleteCount: number;
  notSubmittedCount: number;
  absentCount: number;
  percentage: number;
  records: StudentCheckingRecord[];
  createdAt: string;
}

export interface DashboardStats {
  classesCount: number;
  studentsCount: number;
  pendingChecksCount: number;
  recentCheckingPercentage: number;
  recentActivity: CheckingSession[];
}

export interface ReportSummary {
  overallPercentage: number;
  totalChecked: number;
  completeTotal: number;
  incompleteTotal: number;
  notSubmittedTotal: number;
  absentTotal: number;
  timeline: {
    date: string;
    percentage: number;
    complete: number;
    incomplete: number;
  }[];
  classComparison: {
    classId: string;
    className: string;
    subject: string;
    percentage: number;
    studentsCount: number;
  }[];
}
