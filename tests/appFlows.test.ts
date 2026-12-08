import { describe, it, expect, beforeEach } from 'vitest';
import { firebaseSync, DEMO_USER_ID } from '../src/services/firebaseSync';
import { localQueue } from '../src/services/localQueue';
import {
  formatDisplayDate,
  formatRelativeDate,
  getSessionTimestamp,
  parseDateToTimestamp,
} from '../src/utils/dateFormat';
import { escapeCsvCell } from '../src/utils/csvExport';
import { getCheckingPreferences, saveCheckingPreferences } from '../src/utils/preferences';

describe('Notebookly Demo Mode & Core App Flows', () => {
  beforeEach(() => {
    localStorage.clear();
    localQueue.clear();
  });

  it('executes full end-to-end CRUD and reporting flows in Demo Mode', async () => {
    // 1. Seed initial demo data & verify dashboard
    firebaseSync.seedSyntheticDemoDataIfEmpty(DEMO_USER_ID);

    const { classes: initialClasses } = await firebaseSync.getClasses(DEMO_USER_ID);
    expect(initialClasses.length).toBeGreaterThan(0);
    expect(initialClasses[0].status).toBe('active');
    expect(typeof initialClasses[0].checkedPercentage).toBe('number');

    const initialDash = await firebaseSync.getDashboard(DEMO_USER_ID);
    expect(initialDash.totalClasses).toBe(initialClasses.length);
    expect(initialDash.totalStudents).toBeGreaterThan(0);

    // 2. Create, update, and read a new class
    const { classItem: createdClass } = await firebaseSync.createClass(
      {
        name: 'Class 9C',
        section: 'c',
        subject: 'Physics',
        academicYear: '2026-2027',
        description: 'Mechanics Lab',
      },
      DEMO_USER_ID
    );
    expect(createdClass.section).toBe('C');
    expect(createdClass.status).toBe('active');

    const { classItem: updatedClass } = await firebaseSync.updateClass(
      createdClass.id,
      { description: 'Updated Mechanics Lab' },
      DEMO_USER_ID
    );
    expect(updatedClass.description).toBe('Updated Mechanics Lab');

    // 3. Create single & bulk students, update & fetch student profile
    const { student: alice } = await firebaseSync.createStudent(
      { name: 'Alice Patel', rollNumber: '01', classId: createdClass.id, notes: 'Prefect' },
      DEMO_USER_ID
    );
    expect(alice.classId).toBe(createdClass.id);

    const bulk = await firebaseSync.createBulkStudents(
      createdClass.id,
      [
        { name: 'Bob Sharma', rollNumber: '02' },
        { name: 'Cara Nair', rollNumber: '03' },
      ],
      DEMO_USER_ID
    );
    expect(bulk.count).toBe(2);

    const { classItem: detailClass, students: detailStudents } = await firebaseSync.getClassById(
      createdClass.id,
      DEMO_USER_ID
    );
    expect(detailClass.studentCount).toBe(3);
    expect(detailStudents).toHaveLength(3);

    await firebaseSync.updateStudent(alice.id, { notes: 'Lab leader' }, DEMO_USER_ID);

    // 4. Create a checking session and verify student history & class completion rate
    const sessionIso = new Date().toISOString();
    const { session } = await firebaseSync.createCheckingSession(
      {
        classId: createdClass.id,
        className: createdClass.name,
        subject: createdClass.subject,
        date: sessionIso,
        title: 'Chapter 1 Check',
        records: [
          { studentId: alice.id, studentName: alice.name, rollNumber: alice.rollNumber, status: 'COMPLETE' },
          { studentId: bulk.students[0].id, studentName: 'Bob Sharma', rollNumber: '02', status: 'INCOMPLETE', remarks: 'Missing diagram' },
          { studentId: bulk.students[1].id, studentName: 'Cara Nair', rollNumber: '03', status: 'COMPLETE' },
        ],
      },
      DEMO_USER_ID
    );
    expect(session.percentage).toBe(67);
    expect(session.completeCount).toBe(2);

    const { session: fetchedSession } = await firebaseSync.getSessionById(session.id, DEMO_USER_ID);
    expect(fetchedSession.id).toBe(session.id);

    const studentProfile = await firebaseSync.getStudentById(alice.id, DEMO_USER_ID);
    expect(studentProfile.student.notes).toBe('Lab leader');
    expect(studentProfile.stats.complete).toBe(1);
    expect(studentProfile.history).toHaveLength(1);

    // 5. Verify Reports time-range filtering
    const weekReport = await firebaseSync.getReports(DEMO_USER_ID, 'week');
    expect(weekReport.totalChecksCount).toBeGreaterThanOrEqual(1);
    expect(weekReport.totalRecords).toBeGreaterThanOrEqual(3);

    const termReport = await firebaseSync.getReports(DEMO_USER_ID, 'term');
    expect(termReport.totalChecksCount).toBeGreaterThanOrEqual(weekReport.totalChecksCount);

    // 6. Save & load demo profile
    const savedProfile = await firebaseSync.saveUserProfile({
      id: DEMO_USER_ID,
      name: 'Dr. Priya Verma',
      email: 'demo@notebookly.local',
      school: 'Greenfield Academy',
    });
    expect(savedProfile.schoolName).toBe('Greenfield Academy');
    const loadedProfile = await firebaseSync.getUserProfile(DEMO_USER_ID);
    expect(loadedProfile?.name).toBe('Dr. Priya Verma');

    // 7. Delete student & class
    await firebaseSync.deleteStudent(alice.id, DEMO_USER_ID);
    const { students: remainingStudents } = await firebaseSync.getStudents(createdClass.id, DEMO_USER_ID);
    expect(remainingStudents).toHaveLength(2);

    await firebaseSync.deleteClass(createdClass.id, DEMO_USER_ID);
    const { classes: afterDeleteClasses } = await firebaseSync.getClasses(DEMO_USER_ID);
    expect(afterDeleteClasses.find((c) => c.id === createdClass.id)).toBeUndefined();

    // 8. Reset seed data restores defaults cleanly
    await firebaseSync.resetSeedData(DEMO_USER_ID);
    const { classes: resetClasses } = await firebaseSync.getClasses(DEMO_USER_ID);
    expect(resetClasses.length).toBe(2);
  });

  it('purges only unscoped legacy cache entries without deleting user-scoped caches', () => {
    localQueue.setCachedEntity('classes_uid123', [{ id: 'c1' }], 'uid123');
    localStorage.setItem('notebookly_cache_legacy_key', JSON.stringify({ data: ['old'], userId: null }));

    localQueue.purgeUnscopedLegacyCache();

    expect(localQueue.getCachedEntity('classes_uid123', 'uid123')).toEqual([{ id: 'c1' }]);
    expect(localStorage.getItem('notebookly_cache_legacy_key')).toBeNull();
  });

  it('parses, sorts chronologically, and formats dates accurately', () => {
    const older = { createdAt: '2026-01-15T10:00:00.000Z', date: 'Jan 15, 2026' };
    const newer = { createdAt: '2026-03-02T10:00:00.000Z', date: 'Mar 02, 2026' };
    expect(getSessionTimestamp(newer)).toBeGreaterThan(getSessionTimestamp(older));
    expect(parseDateToTimestamp('invalid-date')).toBe(0);
    expect(formatDisplayDate('2026-03-02T10:00:00.000Z')).toMatch(/2026/);

    const todayIso = new Date().toISOString();
    expect(formatRelativeDate(todayIso)).toBe('Today');

    const yesterdayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    expect(formatRelativeDate(yesterdayIso)).toBe('Yesterday');
  });

  it('escapes CSV cells safely and neutralizes formula injection', () => {
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell('=SUM(A1:A10)')).toBe('"\'=SUM(A1:A10)"');
    expect(escapeCsvCell('+cmd|calc')).toBe('"\'+cmd|calc"');
    expect(escapeCsvCell(null)).toBe('""');
  });

  it('persists checking preferences in localStorage', () => {
    expect(getCheckingPreferences()).toEqual({ feedbackEnabled: true, autoAdvance: false });
    saveCheckingPreferences({ autoAdvance: true, feedbackEnabled: false });
    expect(getCheckingPreferences()).toEqual({ feedbackEnabled: false, autoAdvance: true });
  });
});
