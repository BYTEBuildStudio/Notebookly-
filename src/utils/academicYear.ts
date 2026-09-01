/**
 * Utility functions for dynamic academic year calculations
 */

export function getCurrentAcademicYear(): string {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-12

  // Typically academic years begin in April-July. If after June, current-next. If before, previous-current.
  if (currentMonth >= 5) {
    return `${currentYear} - ${currentYear + 1}`;
  } else {
    return `${currentYear - 1} - ${currentYear}`;
  }
}

export function getAcademicYearOptions(yearsBack = 2, yearsForward = 2): string[] {
  const currentYear = new Date().getFullYear();
  const options: string[] = [];

  for (let i = -yearsBack; i <= yearsForward; i++) {
    const start = currentYear + i;
    options.push(`${start} - ${start + 1}`);
  }

  return options;
}
