import {
  UserProfile,
  ClassItem,
  Student,
  CheckingSession,
  DashboardStats,
  ReportSummary,
} from '../types';

const API_BASE = '/api';

function getAuthToken(): string | null {
  return localStorage.getItem('notebookly_token') || 'usr_anita_sharma';
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}: Request failed`);
  }

  return data;
}

export const api = {
  // Auth
  async register(data: { name: string; email: string; password: string }) {
    return request<{ token: string; user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async login(data: { email: string; password: string }) {
    return request<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async googleLogin() {
    return request<{ token: string; user: UserProfile }>('/auth/google', {
      method: 'POST',
    });
  },

  async getMe() {
    return request<{ user: UserProfile }>('/auth/me');
  },

  async forgotPassword(email: string) {
    return request<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async updateProfile(data: Partial<UserProfile>) {
    return request<{ user: UserProfile }>('/user/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Classes
  async getClasses() {
    return request<{ classes: ClassItem[] }>('/classes');
  },

  async getClassById(id: string) {
    return request<{
      classItem: ClassItem;
      students: Student[];
      sessions: CheckingSession[];
    }>(`/classes/${id}`);
  },

  async createClass(data: {
    name: string;
    section?: string;
    subject: string;
    academicYear: string;
    description?: string;
  }) {
    return request<{ classItem: ClassItem }>('/classes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateClass(id: string, data: Partial<ClassItem>) {
    return request<{ classItem: ClassItem }>(`/classes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteClass(id: string) {
    return request<{ message: string }>(`/classes/${id}`, {
      method: 'DELETE',
    });
  },

  // Students
  async getStudents(classId?: string) {
    const url = classId ? `/students?classId=${encodeURIComponent(classId)}` : '/students';
    return request<{ students: Student[] }>(url);
  },

  async getStudentById(id: string) {
    return request<{
      student: Student;
      classItem?: ClassItem;
      history: Array<{
        sessionId: string;
        date: string;
        title: string;
        subject: string;
        status: string;
      }>;
      stats: {
        totalChecks: number;
        complete: number;
        incomplete: number;
        notSubmitted: number;
        absent: number;
      };
    }>(`/students/${id}`);
  },

  async createStudent(data: {
    name: string;
    rollNumber: string;
    classId: string;
    notes?: string;
  }) {
    return request<{ student: Student }>('/students', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async createBulkStudents(classId: string, students: Array<{ name: string; rollNumber?: string; notes?: string }>) {
    return request<{ count: number; students: Student[] }>('/students/bulk', {
      method: 'POST',
      body: JSON.stringify({ classId, students }),
    });
  },

  async updateStudent(id: string, data: Partial<Student>) {
    return request<{ student: Student }>(`/students/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteStudent(id: string) {
    return request<{ message: string }>(`/students/${id}`, {
      method: 'DELETE',
    });
  },

  // Checking Sessions
  async getSessions(classId?: string) {
    const url = classId ? `/sessions?classId=${encodeURIComponent(classId)}` : '/sessions';
    return request<{ sessions: CheckingSession[] }>(url);
  },

  async getCheckingSessions(classId?: string) {
    return this.getSessions(classId);
  },

  async getSessionById(id: string) {
    return request<{ session: CheckingSession }>(`/sessions/${id}`);
  },

  async getCheckingSessionById(id: string) {
    return this.getSessionById(id);
  },

  async createSession(data: {
    classId: string;
    className?: string;
    subject?: string;
    date?: string;
    title?: string;
    records: Array<{
      studentId?: string;
      studentName: string;
      rollNumber: string;
      status: string;
      remarks?: string;
      notes?: string;
    }>;
  }) {
    return request<{ session: CheckingSession }>('/sessions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async createCheckingSession(data: {
    classId: string;
    className?: string;
    subject?: string;
    date?: string;
    title?: string;
    records: Array<{
      studentId?: string;
      studentName: string;
      rollNumber: string;
      status: string;
      remarks?: string;
      notes?: string;
    }>;
  }) {
    return this.createSession(data);
  },

  // Dashboard & Reports
  async getDashboard() {
    return request<DashboardStats>('/dashboard');
  },

  async getReports() {
    return request<ReportSummary>('/reports');
  },

  // OCR Scanner
  async scanRegisterOCR(imageBase64?: string, sampleType?: string) {
    return request<{
      success: boolean;
      provider: string;
      students: Array<{ name: string; rollNumber: string; notes?: string }>;
      detectedStudents: Array<{ name: string; rollNumber: string; notes?: string }>;
      detectedCount: number;
    }>('/scanner/ocr', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, sampleType }),
    }).then((res) => ({
      ...res,
      detectedStudents: res.students || res.detectedStudents || [],
    }));
  },

  // Data Reset
  async resetSeedData() {
    return request<{ success: boolean; message: string }>('/data/reset', {
      method: 'POST',
    });
  },
};
