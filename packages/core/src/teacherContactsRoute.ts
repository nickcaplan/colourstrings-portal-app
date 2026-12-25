import { stagingDirectEntry } from './stagingDirectEntry';

export const TEACHER_CONTACTS_PATH = '/explore/staff/teacher-contacts/';
export const TEACHER_CONTACT_ROLES = ['office', 'teacher', 'parent', 'finance', 'admissions'] as const;
export type TeacherContactRole = typeof TEACHER_CONTACT_ROLES[number];
export const teacherContactsAvailable = stagingDirectEntry;
export function teacherContactsHref(role: TeacherContactRole, id?: string) {
  const query = new URLSearchParams({ from: role });
  if (id) query.set('teacher', id);
  return `${TEACHER_CONTACTS_PATH}?${query}`;
}
