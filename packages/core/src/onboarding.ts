import { esc, joinNames } from "./format";
import type { InviteInfo, Profile } from "./types";

export type JoinStage = "set" | "done";
export const MIN_PASSWORD = 10;

/** The page an invited teacher or parent lands on. Shared by both apps so the flow looks the same. */
const kids = (i: InviteInfo): string => joinNames(i.children);
const teacherName = (i: InviteInfo): string => (i.role === "teacher" ? (i.name ?? "").split(" ")[0] : "") || "";
export function joinView(info: InviteInfo, stage: JoinStage, err: string, who: "staff" | "parents"): string {
  const wrap = (inner: string) => `<div class="wrap"><div class="content"><div class="signin-card"><div class="card">${inner}</div></div></div></div>`;
  if (info.state !== "pending" && stage !== "done") {
    const msg = info.state === "accepted" ? "This invite has already been used. Sign in with the password you chose."
      : info.state === "missing" ? "This link is not valid. Check you copied all of it, or ask the office for a new one."
      : info.state === "replaced" ? "A newer link was sent to you. Use the newest link, or ask the office if you cannot find it."
      : "This invite has expired or was cancelled. Ask the office to send you a new one.";
    return wrap(`<h2 class="signin-title">This link can't be used</h2><div class="signin-sub">Colourstrings Music School</div>
      <div class="alertrow" style="margin:0 0 14px">${esc(msg)}</div>
      <button class="bigbtn" style="width:100%;margin:0" data-act="joinsignin">Go to sign in</button>`);
  }
  const first = teacherName(info);
  const teacher = who === "staff";
  if (stage === "done") {
    const tips = teacher
      ? ["Open a lesson day and tap each pupil in turn. Every tap saves straight away.", "When everyone is marked, confirm the register. The office sees it at once.", "You can email a pupil's parents from a lesson. The office keeps a log."]
      : ["See each lesson's attendance and the notes your teacher shares.", "Report an absence in a few taps. You can change or remove it until the lesson day.", "Add this page to your phone's home screen: Share, then Add to Home Screen."];
    return wrap(`<div class="join-step">Step 2 of 2</div><h2 class="signin-title">You're all set${first ? ", " + esc(first) : ""}</h2>
      <div class="signin-sub">${teacher ? "Your teacher account is ready." : `Your account for ${esc(kids(info))} is ready.`}</div>
      <ul class="join-tips">${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${teacher ? '<div class="note-meta" style="margin:0 0 12px">The office adds your timetable, so your day may be empty until they do.</div>' : ""}
      <button class="bigbtn" style="width:100%;margin:0" data-act="joindone">${teacher ? "Go to my lessons" : "Open my lessons"}</button>`);
  }
  return wrap(`<div class="join-step">Step 1 of 2</div><h2 class="signin-title">Welcome${first ? ", " + esc(first) : " to Colourstrings"}</h2>
    <div class="signin-sub">${teacher ? "The office has invited you to Colourstrings. Set a password to open your lessons and registers." : `The office has invited you to Colourstrings. Set a password to see lessons and notes for ${esc(kids(info))}.`}</div>
    <form id="joinform" autocomplete="on" novalidate>
      <input class="field" type="email" name="email" autocomplete="username" value="${esc(info.email ?? "")}" readonly aria-label="Your email address">
      <div class="pwrow"><input class="field" name="password" type="password" autocomplete="new-password" placeholder="Choose a password" aria-describedby="pwhint"><button type="button" class="pwtoggle" data-act="togglepw" aria-label="Show password" aria-pressed="false">Show</button></div>
      <input class="field" name="confirm" type="password" autocomplete="new-password" placeholder="Type it again" aria-label="Confirm password">
      <div class="note-meta" id="pwhint" style="margin:-2px 0 12px">At least ${MIN_PASSWORD} characters. A few words together works well.</div>
      ${err ? `<div class="alertrow" role="alert" style="margin:0 0 12px">${esc(err)}</div>` : ""}
      <button class="bigbtn" style="width:100%;margin:0" type="submit">Create my account</button>
    </form>
    <div class="stay"><button type="button" class="reset" data-act="joinsignin">I already have an account</button></div>`);
}

/** Shown from "Forgot password". The real service would email a one-use link; this site never sends email. */
export function forgotView(sent: boolean, email: string): string {
  const wrap = (inner: string) => `<div class="wrap"><div class="content"><div class="signin-card"><div class="card">${inner}</div></div></div></div>`;
  if (sent) return wrap(`<h2 class="signin-title">Check your email</h2><div class="signin-sub">Colourstrings Music School</div>
    <div class="note-meta" style="margin:0 0 14px">If ${esc(email)} has an account, we have sent a reset link. It works once and expires after 1 hour.</div>
    <button class="bigbtn" style="width:100%;margin:0" data-act="forgotback">Back to sign in</button>`);
  return wrap(`<h2 class="signin-title">Reset your password</h2><div class="signin-sub">We will email you a link to choose a new one.</div>
    <form id="forgotform" novalidate><input class="field" name="email" type="email" autocomplete="username" placeholder="Email address" value="${esc(email)}" required>
    <button class="bigbtn" style="width:100%;margin:2px 0 0" type="submit">Send reset link</button></form>
    <div class="stay"><button type="button" class="reset" data-act="forgotback">Back to sign in</button></div>`);
}

export interface ProfileUi { saved: string; err: string; pwOk: string; pwErr: string; name: string; phone: string; firstName?: string; demoNote: boolean; tab?: "details" | "password" | "notify"; displayName?: string; prefs?: { absenceEmail: boolean; inApp: boolean }; prefsSaved?: string }
/** One profile page for teachers, office and parents. */
export function profileView(p: Profile, u: ProfileUi): string {
  return `<div class="wrap"><div class="content"><div class="signin-card" style="max-width:480px"><button type="button" class="pf-back" data-act="profileback"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</button>
    <div class="card pf-card"><h2 class="signin-title" style="text-align:left">Your profile</h2>
      <div class="signin-sub" style="text-align:left">${p.role === "parent" ? "Parent" : p.role === "office" ? "Office" : "Teacher"} account</div>
      <div class="ptabs" aria-label="Profile sections">${([["details", "Details"], ...(p.role === "teacher" ? [["notify", "Alerts"]] : []), ["password", "Password"]] as const).map(([k, l]) => `<button type="button" aria-pressed="${(u.tab ?? "details") === k}" class="${(u.tab ?? "details") === k ? "on" : ""}" data-act="pftab" data-tab="${k}">${l}</button>`).join("")}</div>
      ${(u.tab ?? "details") !== "details" ? "" : `<form id="profileform" novalidate>
        <label class="pf-l" for="pfName">Name</label><input class="field" id="pfName" name="name" autocomplete="name" value="${esc(u.name)}">
        ${p.role === "teacher" ? `<label class="pf-l" for="pfShown">Name parents see (optional)</label><input class="field" id="pfShown" name="displayName" maxlength="40" value="${esc(u.displayName ?? "")}" placeholder="${esc(u.name)}">` : ""}
        ${p.role === "parent" ? `<label class="pf-l" for="pfFirst">Your first name (optional)</label><input class="field" id="pfFirst" name="firstName" autocomplete="given-name" maxlength="30" value="${esc(u.firstName ?? "")}">` : ""}
        <label class="pf-l" for="pfEmail">Email</label><input class="field" id="pfEmail" type="email" value="${esc(p.email)}" readonly aria-describedby="pfEmailNote">
        <div class="note-meta" id="pfEmailNote" style="margin:-4px 0 10px">${p.role === "office" ? "Your email address is your sign-in." : "To change your email address, ask the office."}</div>
        <label class="pf-l" for="pfPhone">Mobile number (optional)</label><input class="field" id="pfPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="07700 900123" value="${esc(u.phone)}">
        ${u.err ? `<div class="alertrow" role="alert" style="margin:0 0 10px">${esc(u.err)}</div>` : ""}
        ${u.saved ? `<div class="pf-ok" role="status">${esc(u.saved)}</div>` : ""}
        <button class="bigbtn" style="width:100%;margin:0" type="submit">Save changes</button>
      </form>`}
    ${u.tab === "notify" ? `<h2 class="signin-title" style="text-align:left;font-size:18px">Alerts about absences</h2>
      <div class="note-meta" style="margin:0 0 6px">When a family reports, changes or removes an absence for one of your pupils.</div>
      <button type="button" role="switch" aria-checked="${u.prefs?.inApp !== false}" class="toggle${u.prefs?.inApp !== false ? " on" : ""}" id="prefInApp" data-act="toggle"><span class="tk"></span><span>In-app alert (the bell)</span></button>
      <button type="button" role="switch" aria-checked="${u.prefs?.absenceEmail !== false}" class="toggle${u.prefs?.absenceEmail !== false ? " on" : ""}" id="prefEmail" data-act="toggle"><span class="tk"></span><span>Email me</span></button>
      ${u.prefsSaved ? `<div class="pf-ok" role="status">${esc(u.prefsSaved)}</div>` : ""}
      <button class="bigbtn" style="width:100%;margin:6px 0 0" data-act="pfprefsave">Save alert settings</button>` : ""}
    ${u.tab === "password" ? `<h2 class="signin-title" style="text-align:left;font-size:18px">Change password</h2>
      <form id="pwform" novalidate autocomplete="off">
        <input class="field" type="email" value="${esc(p.email)}" autocomplete="username" hidden readonly>
        <label class="pf-l" for="pwCur">Current password</label><div class="pwrow"><input class="field" id="pwCur" name="cur" type="password" autocomplete="current-password"><button type="button" class="pwtoggle" data-act="togglepw" aria-label="Show password" aria-pressed="false">Show</button></div>
        <label class="pf-l" for="pwNew">New password</label><input class="field" id="pwNew" name="next" type="password" autocomplete="new-password" aria-describedby="pwHint">
        <div class="note-meta" id="pwHint" style="margin:-4px 0 10px">At least 10 characters, and different from your current one.</div>
        <label class="pf-l" for="pwNew2">New password again</label><input class="field" id="pwNew2" name="next2" type="password" autocomplete="new-password">
        ${u.pwErr ? `<div class="alertrow" role="alert" style="margin:0 0 10px">${esc(u.pwErr)}</div>` : ""}
        ${u.pwOk ? `<div class="pf-ok" role="status">${esc(u.pwOk)}</div>` : ""}
        <button class="bigbtn" style="width:100%;margin:0" type="submit">Change password</button>
      </form>` : ""}</div>
    <div class="card pf-card"><button class="bigbtn danger" style="width:100%;margin:0" data-act="signout">Sign out</button></div>
  </div></div></div>`;
}
