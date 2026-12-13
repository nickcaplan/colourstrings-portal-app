import type { Status } from "./statuses";
import type { Role, Session } from "./types";
export const legacyAccounts: {email:string;password:string;session:Session}[] = [
  { email: "teacher-fixture@example.test", password: "demo", session: { userId: "t-demo-cedar", role: "teacher", name: "Dara Fallowmere", email: "teacher-fixture@example.test" } },
  { email: "office@example.co.uk", password: "demo", session: { userId: "office-1", role: "office", name: "Office", email: "office@example.co.uk" } },
  { email: "parent@example.co.uk", password: "demo", session: { userId: "par-example", role: "parent", name: "The Example Family", email: "parent@example.co.uk", firstName: "Jordan" } },
  { email: "parent2@example.co.uk", password: "demo", session: { userId: "par-example-2", role: "parent", name: "The Example Family", email: "parent2@example.co.uk", firstName: "Sam" } },
];
export const legacyRoom = {"t-demo-cedar|2026-12-12":"Studio Ash"};
export const legacyGroup = "Saturday Ensemble (shared with Soren Malloway)";
export function legacySeed(d: string) {
  const teachers: {id:string;name:string;room:string}[] = [
    { id: "t-demo-cedar", name: "Dara Fallowmere", room: "Studio Cedar" },
    { id: "t-demo-ash", name: "Soren Malloway", room: "Studio Ash" },
    { id: "t-demo-beech", name: "Niko Fenholt", room: "Studio Beech" },
    { id: "t-demo-chestnut", name: "Orla Fernholm", room: "Studio Chestnut" },
    { id: "t-demo-elm", name: "Talia Mosswick", room: "Studio Elm" },
    { id: "t-demo-hazel", name: "Evren Larkmere", room: "Studio Hazel" },
  ];
  const slots: {id:string;teacherId:string;date:string;time:string;title:string;kind:"instrument"|"group";pupilId?:string;group?:string}[] = [];
  const mine: [string, string, string][] = [
    ["08:35 - 09:05", "Ari Fellwick", "p-ada"], ["09:05 - 09:50", "Juno Valegrove", "p-demo-juno"],
    ["09:50 - 10:20", "Ivo Alderfen", "p-bram"], ["10:20 - 10:50", "Pia Birchgrove", "p-calla"],
    ["10:50 - 11:35", "Remy Oakmere", "p-elio"], ["12:20 - 12:50", "Zia Maplefen", "p-fern"],
  ];
  mine.forEach(([time, title, pupilId], i) => slots.push({ id: `s-demo-cedar-${i}`, teacherId: "t-demo-cedar", date: d, time, title, kind: "instrument", pupilId }));
  // Group lessons are marked per child, like the old register: one row and one mark each.
  for (let i = 0; i < 14; i++)
    slots.push({ id: `s-demo-cedar-choir-${i}`, teacherId: "t-demo-cedar", date: d, time: "13:05 - 13:50", title: `Choir child ${i + 1}`, kind: "group", pupilId: `p-choir-${i}`, group: "Saturday Ensemble (shared with Soren Malloway)" });
  const counts: Record<string, number> = { "t-demo-ash": 9, "t-demo-beech": 8, "t-demo-chestnut": 10, "t-demo-elm": 6, "t-demo-hazel": 4 };
  for (const [tid, n] of Object.entries(counts))
    for (let i = 0; i < n; i++) slots.push({ id: `s-${tid}-${i}`, teacherId: tid, date: d, time: `${String(9 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`, title: `Demo pupil ${tid.slice(2, 5)}-${i + 1}`, kind: "instrument", pupilId: `p-${tid}-${i}` });
  const marks: Record<string, {status:Status;at:string}> = {};
  // Two sample teachers are fully marked; one is partly marked.
  for (const sl of slots) {
    const n = Number(sl.id.split("-").pop());
    if (sl.teacherId === "t-demo-ash" || sl.teacherId === "t-demo-beech") marks[sl.id] = { status: n === 3 ? "late" : "present", at: "11:00" };
    if (sl.teacherId === "t-demo-chestnut" && n < 7) marks[sl.id] = { status: n === 4 ? "absent" : "present", at: "11:40" };
  }
  return {
    teachers, slots, marks,
    lastSaved: { "t-demo-ash": "11:31", "t-demo-beech": "10:52", "t-demo-chestnut": "11:40" },
    notes: [], emails: [], absences: [], cancelled: {}, audit: [], invites: [], accounts: [], profiles: {},
  };
}
