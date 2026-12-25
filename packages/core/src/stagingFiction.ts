// Written from scratch for Staging. No imports from the school's register or standard fixture.
const extendedRoster = import.meta.env.MODE === 'portal-guest' && import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging';
const extraTeachers = [
  { id: 't-alder', name: 'Maren Whitlock', room: 'Studio Rowan', subjects: ["Cello"], started: '2022-09-17', dbsChecked: '2025-08-27' },
  { id: 't-birch', name: 'Etta Fenbrook', room: 'Studio Aspen', subjects: ["Kindergarten"], started: '2021-09-11', dbsChecked: '2024-08-29' },
  { id: 't-beech', name: 'Ivo Ashcombe', room: 'Studio Beech', subjects: ["Guitar"], started: '2023-01-14', dbsChecked: '2025-12-18' },
  { id: 't-hazel', name: 'Rhea Marlowe', room: 'Studio Hazel', subjects: ["Violin"], started: '2024-09-14', dbsChecked: '2024-08-21' },
  { id: 't-lime', name: 'Seth Dunsmere', room: 'Studio Lime', subjects: ["Double bass"], started: '2020-09-12', dbsChecked: '2025-08-20' },
  { id: 't-willow', name: 'Anya Greythorn', room: 'Studio Chestnut', subjects: ["Piano"], started: '2023-09-16', dbsChecked: '2026-08-19' },
  { id: 't-yew', name: 'Oren Fieldwick', room: 'Studio Yew', subjects: ["Ensemble"], started: '2025-01-11', dbsChecked: null },
];
const stagingTeachingRoster = [
  { id: 't-maple', name: 'Nell Wrenford', room: 'Studio Birch', subjects: ["Piano"], started: '2019-09-14', dbsChecked: '2025-08-20' },
  { id: 't-oak', name: 'Idris Bellmere', room: 'Studio Willow', subjects: ["Flute"], started: '2021-09-11', dbsChecked: '2024-08-28' },
  { id: 't-elm', name: 'Cleo Fernwick', room: 'Studio Maple', subjects: ["Violin", "Viola"], started: '2020-09-12', dbsChecked: '2026-08-19' },
  ...(extendedRoster ? extraTeachers : []),
];
// Archived staff are not account, timetable or assignment fixtures.
export const stagingFormerTeachers = extendedRoster ? [
  { id: 't-ash', name: 'Mira Alderwick', room: '', subjects: ['Guitar'], started: '2018-09-15', dbsChecked: '2022-08-24' },
] : [];
// Keep record fields out of the ordinary browser-local teacher list. All values here are invented.
export const stagingTeachers = stagingTeachingRoster.map(({ id, name, room }) => ({ id, name, room }));
type OfficeDetails = {
  address?: { lines: string[]; town: string; county?: string; postcode: string };
  mobile?: string;
  emergency?: { name: string; relationship: string; phone: string };
  car?: { registration: string; make: string; model: string; colour: string };
};
const officeDetails: Readonly<Partial<Record<string, OfficeDetails>>> = {
  't-maple': {
    address: { lines: ['14 Silver Birch Walk'], town: 'Northmere', county: 'Westmere', postcode: 'ZZ1 1ZZ' },
    mobile: '07700 900104',
    emergency: { name: 'Rowan Wrenford', relationship: 'Sibling', phone: '07700 900105' },
    car: { registration: 'ZZ00 ZAA', make: 'Toyota', model: 'Yaris', colour: 'Blue' },
  },
  't-oak': {
    address: { lines: ['Flat 2', '8 Larkspur Lane'], town: 'Eastmere', postcode: 'ZZ2 2ZZ' },
    mobile: '07700 900106',
    emergency: { name: 'Amara Bellmere', relationship: 'Partner', phone: '07700 900107' },
  },
};
export function stagingTeacherRecord(id: string) {
  const current = stagingTeachingRoster.find(t => t.id === id);
  const teacher = current ?? stagingFormerTeachers.find(t => t.id === id);
  if (!teacher) return null;
  return { ...teacher, ...officeDetails[id], active: !!current, dob: null as string | null };
}
export const stagingPupils = ['Milo Alderby', 'Tess Brookmere', 'Orin Dalefer'];
export const stagingLessonDate = '2026-12-12';
export const stagingDays = ['2026-11-14','2026-11-21','2026-12-05',stagingLessonDate,'2026-12-19','2027-01-16','2027-01-30'];
export const guestColleagueAccounts = [
  { email: 'teacher2@example.test', password: 'demo', session: { userId: 't-oak', role: 'teacher' as const, name: stagingTeachers[1].name, email: 'teacher2@example.test' } },
  { email: 'teacher3@example.test', password: 'demo', session: { userId: 't-elm', role: 'teacher' as const, name: stagingTeachers[2].name, email: 'teacher3@example.test' } },
  ...(extendedRoster ? extraTeachers.map((teacher, index) => { const email = `teacher${index + 4}@example.test`; return { email, password: 'demo', session: { userId: teacher.id, role: 'teacher' as const, name: teacher.name, email } }; }) : []),
];
export const stagingFiction = {
  teachers: stagingTeachers,
  slots: stagingDays.flatMap((date, day) => stagingPupils.map((title, i) => ({
    id: `lesson-fixture-${day}-${i}`, teacherId: stagingTeachers[i < 2 ? 0 : 1].id, date,
    time: ['10:10 - 10:35','10:40 - 11:05','12:15 - 12:35'][i], title, kind: 'instrument' as const, pupilId: `p-fixture-${i}`,
  }))),
  accounts: [
    { email: 'teacher@example.test', password: 'demo', session: { userId: 't-maple', role: 'teacher' as const, name: stagingTeachers[0].name, email: 'teacher@example.test' } },
    ...(import.meta.env.MODE === 'portal-guest' ? guestColleagueAccounts : []),
    { email: 'office@example.test', password: 'demo', session: { userId: 'office-fixture', role: 'office' as const, name: 'Office', email: 'office@example.test' } },
    { email: 'parent@example.test', password: 'demo', session: { userId: 'parent-fixture', role: 'parent' as const, name: 'Alderby family', firstName: 'Jules', email: 'parent@example.test' } },
  ],
  portal: { id: 'p-fixture-0', name: stagingPupils[0], time: '10:10 - 10:35', teacher: stagingTeachers[0].name, what: 'Piano' },
  families: { 'parent-fixture': ['p-fixture-0'] },
};

// A small starter inbox for the fictional Staging guest build only. No mail metadata or destination addresses.
export function stagingMessageHistory() {
  const at = '5 Dec 10:20', ts = Date.UTC(2026, 11, 5, 10, 20);
  const nell = stagingTeachers[0], idris = stagingTeachers[1];
  return {
    emails: [
      {
        id: 'staging-story-piano', slotId: 'compose', teacherId: nell.id, teacherName: nell.name,
        to: 'All Piano families', subject: 'Piano books for Saturday', at, ts,
        pupilIds: ['p-fixture-0', 'p-fixture-1'], bodyText: 'Please bring your piano book on Saturday. We’ll start with the pieces on page eight.', readBy: [],
        msgs: [
          { id: 'story-piano-1', from: 'parent' as const, name: 'Jules', text: 'Milo has the blue book. Is that the right one?', at: '5 Dec 11:05', ts: ts + 2700000, familyId: 'p-fixture-0', by: 'parent-fixture', read: true },
          { id: 'story-piano-2', from: 'teacher' as const, name: nell.name, text: 'Yes, the blue book is the one. Thank you!', at: '5 Dec 11:25', ts: ts + 3900000, familyId: 'p-fixture-0', read: false },
        ],
      },
      {
        id: 'staging-story-practice', slotId: 'parent', teacherId: nell.id, teacherName: nell.name, startedBy: 'parent' as const,
        to: nell.name, subject: 'Practice for the duet', at: '2 Dec 17:30', ts: Date.UTC(2026, 11, 2, 17, 30), familyId: 'p-fixture-0',
        pupilIds: ['p-fixture-0'], readBy: ['parent-fixture'],
        msgs: [{ id: 'story-practice-1', from: 'parent' as const, name: 'Jules', text: 'Which part should Milo practise for the duet?', at: '2 Dec 17:30', ts: Date.UTC(2026, 11, 2, 17, 30), familyId: 'p-fixture-0', by: 'parent-fixture', read: false }],
      },
    ],
    colleagues: [{
      id: 'staging-story-cover', sender: nell.id, recipient: idris.id, subject: 'Saturday warm-up',
      messages: [
        { id: 'story-cover-1', author: nell.id, text: 'Could you lead the warm-up while I set up the piano?', at: '5 Dec 12:00', ts: ts + 6000000, read: true },
        { id: 'story-cover-2', author: idris.id, text: 'Yes, I’ll start with the rhythm game.', at: '5 Dec 12:15', ts: ts + 6900000, read: false },
      ],
    }],
  };
}
