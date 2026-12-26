#!/usr/bin/env python3
"""Builds the static guide pages into the repo root. Edit content here, run: python3 scripts/build.py"""
import hashlib, html, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Public entry uses the friendly host, not a receipt host with Explore disabled.
PORTAL_EXPLORE = "https://colourstrings-portal.pages.dev/explore/"
PORTAL_ADMISSIONS_GUIDE = PORTAL_EXPLORE + "admissions/guide/"
# Deterministic cache key: regenerating at the same source must not rewrite the pages.
PANEL_SOURCE = ROOT.parent / "packages/core/src/shared-navigation.js"
asset_sources = [pathlib.Path(__file__), PANEL_SOURCE, *(ROOT / "assets" / name for name in ("styles.css", "app.js", "theme.js"))]
STAMP = hashlib.sha256(b"".join(source.read_bytes() for source in asset_sources)).hexdigest()[:12]

NAV = [
    ("Start here", [
        ("index.html", "Welcome"),
        ("getting-started.html", "Getting started"),
        ("not-yet-live.html", "Not live yet"),
    ]),
    ("For teachers", [
        ("teacher-register.html", "Take a register"),
        ("teacher-notes.html", "Lesson notes and emailing parents"),
        ("teacher-timetable.html", "Your timetable"),
        ("teacher-reports.html", "End-of-year reports"),
        ("teacher-messages.html", "Messages"),
        ("teacher-invoices.html", "Try a sample staff invoice"),
    ]),
    ("For the office", [
        ("office-dashboard.html", "The office dashboard"),
        ("office-registers.html", "Registers overview"),
        ("office-people.html", "People and roles"),
        ("office-onboarding.html", "Onboarding and invites"),
        ("office-rooms.html", "Rooms"),
        ("office-activity.html", "Activity log"),
        ("office-reports.html", "Reports progress"),
        ("office-finance.html", "Finance: invoices and reminders"),
    ]),
    ("For parents", [
        ("parent-home.html", "Home and reporting an absence"),
        ("parent-timetable.html", "Timetable"),
        ("parent-register.html", "Attendance"),
        ("parent-invoices.html", "View invoices"),
        ("parent-reports.html", "Reports"),
        ("parent-messages.html", "Messages"),
    ]),
]

KEYWORDS = {
    "index.html": "welcome start help guide",
    "getting-started.html": "password sign in login logout account dark mode light tour search teachers students pupils by name",
    "people-pages.html": "pupil student teacher profile page dob birthday",
    "not-yet-live.html": "coming soon invoices payments tour email missing",
    "teacher-register.html": "attendance present late absent cancelled mark today",
    "teacher-notes.html": "note email parents practise practice visible",
    "teacher-timetable.html": "week classes room dates term",
    "teacher-reports.html": "end of year write reports progress",
    "teacher-invoices.html": "invoice staff pay period submit invoice PDF",
    "teacher-messages.html": "send message class group families recipients",
    "office-dashboard.html": "home today attention registers absences",
    "office-registers.html": "live registers edit past fix incomplete",
    "office-finance.html": "money balances invoices deposits bursary reminders payments extras staff",
    "office-people.html": "roles director head of department permissions",
    "office-onboarding.html": "invite invites sign up link expired chase",
    "office-rooms.html": "room change where",
    "office-activity.html": "log history who did what trail",
    "office-reports.html": "reports notes publish writing stage progress",
    "parent-home.html": "absent absence away sick report next lessons",
    "parent-timetable.html": "week lessons room teacher dates",
    "parent-register.html": "attendance late absent term percentage",
    "parent-reports.html": "end of year reports read teacher",
    "parent-messages.html": "message teacher reply conversation",
    "parent-invoices.html": "invoice parent payment paid due breakdown ask finance",
}

def search_index():
    rows = []
    for group, items in NAV:
        for href, label in items:
            rows.append({"url": href, "title": label, "section": group, "keywords": KEYWORDS.get(href, "")})
    return rows

# Keep the header order independent of the order in which chapters are authored.
TOP = [("Start here", "index.html", "Start here"), ("Parents", "parent-home.html", "For parents"),
       ("Teachers", "teacher-register.html", "For teachers"), ("Office", "office-dashboard.html", "For the office")]

def chapter(current):
    return next(((group, items) for group, items in NAV if any(href == current for href, _ in items)), NAV[0])

def menu_icon(markup):
    return f'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{markup}</svg>'

MENU_ICONS = {
    "Start here": '<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
    "Parents": '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
    "Teachers": '<rect x="3" y="3" width="18" height="12" rx="2"/><path d="M8 21l4-6 4 6M8 9h8"/>',
    "Office": '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12a20 20 0 0 0 18 0m-9 0v3"/>',
    "Explore the Portal": '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6z"/>',
}


def menu_label(label):
    symbol = menu_icon(MENU_ICONS[label])
    arrow = menu_icon('<path d="m10 6 6 6-6 6"/>')
    return f'<span class="guide-menu-symbol">{symbol}</span><span>{label}</span><span class="guide-menu-arrow">{arrow}</span>'


def top_links(current, menu=False):
    section, _ = chapter(current)
    out = []
    for label, href, group in TOP:
        # Brand is the only Home link. Start here is the existing Getting started page.
        if group == "Start here":
            href = "getting-started.html"
        exact = ' aria-current="page"' if href == current else ''
        within = ' class="within"' if group == section else ''
        out.append(f'<li><a href="{href}"{within}{exact}>{menu_label(label) if menu else label}</a></li>')
    if menu:
        out.append(f'<li><a href="{PORTAL_EXPLORE}">{menu_label("Explore the Portal")}</a></li>')
    return ''.join(out)

def local_links(current):
    section, items = chapter(current)
    out = []
    for href, label in items:
        if href == 'index.html':
            continue
        mark = ' class="current" aria-current="page"' if href == current else ''
        out.append(f'<li><a href="{href}"{mark}>{html.escape(label)}</a></li>')
    return html.escape(section), '\n'.join(out)

def breadcrumb(current):
    if current == 'index.html':
        return ''
    group, _ = chapter(current)
    label = next(label for label, _, section in TOP if section == group)
    return f'<nav class="guide-breadcrumb" aria-label="Breadcrumb"><span>{label}</span></nav>'

PAGE = """<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · Colourstrings Portal guide</title>
<meta name="description" content="{desc}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="assets/styles.css?v={stamp}">
<link rel="modulepreload" href="assets/shared-navigation.js">
<script src="assets/theme.js?v={stamp}"></script>
</head>
<body>
<header class="topbar">
  <button type="button" id="nav-toggle" class="guide-icon" aria-label="Menu" aria-haspopup="dialog" aria-expanded="false" aria-controls="guide-menu">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
  </button>
  <a class="brand" href="index.html" aria-label="Portal guide home"{home_current}><img class="brand-light" src="assets/logo.jpg" alt=""><img class="brand-dark" src="assets/logo-dark.png" alt=""><span>Portal guide</span></a>
  <nav class="guide-shortcuts" aria-label="Guide navigation"><ul>{shortcuts}</ul></nav>
  <button type="button" id="search-toggle" class="guide-icon" aria-label="Search" aria-haspopup="dialog" aria-expanded="false" aria-controls="guide-search">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
  </button>
</header>
<dialog id="guide-menu" class="guide-panel" aria-labelledby="guide-menu-title">
  <div class="guide-panel-head"><h2 id="guide-menu-title">Menu</h2><div class="guide-menu-controls">
    <button type="button" id="theme-toggle" class="guide-menu-control" aria-label="Switch to dark mode" title="Switch to dark mode">
      <svg class="guide-menu-sun" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      <svg class="guide-menu-moon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
    </button>
    <button type="button" class="guide-menu-control" data-nav-close aria-label="Close" title="Close"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
  </div></div>
  <nav aria-label="Guide navigation"><ul class="guide-panel-links">{menu}</ul></nav>
</dialog>
<dialog id="guide-search" class="guide-panel" aria-labelledby="guide-search-title">
  <div class="guide-panel-head"><h2 id="guide-search-title">Search</h2><button type="button" class="guide-menu-control" data-nav-close aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
  <input id="nav-search" type="search" placeholder="Search the guide" aria-label="Search the guide" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="search-suggestions" autocomplete="off">
  <p id="search-status" role="status"></p>
  <ul id="search-suggestions" role="listbox" aria-label="Matching pages" class="guide-panel-links"></ul>
</dialog>
<div class="shell">
  <nav id="sidebar" aria-label="Chapter contents"><p class="nav-group">{local_title}</p><ul>{local_nav}</ul></nav>
  <main>
{breadcrumb}
    <details class="guide-chapter"><summary>In this chapter</summary><nav aria-label="Chapter contents"><ul>{local_nav}</ul></nav></details>
{body}
    <footer class="page-footer">Portal: <a href="{portal_explore}">explore without signing in</a></footer>
  </main>
</div>
<script src="assets/search-index.js?v={stamp}"></script>
<script type="module" src="assets/app.js?v={stamp}"></script>
</body>
</html>
"""

# Only select variants captured against the same Portal release as this guide.
SHOT_SET = "current"

def shot_dimensions(src):
    # PNG and WebP store intrinsic dimensions in their headers. Read just those
    # bytes so the static build needs no third-party image library.
    with (ROOT / src).open("rb") as image:
        header = image.read(30)
    if len(header) >= 24 and header.startswith(b"\x89PNG\r\n\x1a\n") and header[12:16] == b"IHDR":
        width = int.from_bytes(header[16:20], "big")
        height = int.from_bytes(header[20:24], "big")
    elif len(header) == 30 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        kind = header[12:16]
        if kind == b"VP8 " and header[23:26] == b"\x9d\x01\x2a":
            width = int.from_bytes(header[26:28], "little") & 0x3fff
            height = int.from_bytes(header[28:30], "little") & 0x3fff
        elif kind == b"VP8L" and header[20] == 0x2f:
            packed = int.from_bytes(header[21:25], "little")
            width, height = (packed & 0x3fff) + 1, ((packed >> 14) & 0x3fff) + 1
        elif kind == b"VP8X":
            width = int.from_bytes(header[24:27], "little") + 1
            height = int.from_bytes(header[27:30], "little") + 1
        else:
            raise ValueError(f"Unknown WebP screenshot header: {src}")
    else:
        raise ValueError(f"Expected PNG or WebP screenshot: {src}")
    if not (width > 0 and height > 0):
        raise ValueError(f"Invalid screenshot dimensions: {src}")
    return f'width="{width}" height="{height}"'

def shot(src, alt, *, mobile_alt=None, desktop_alt=None):
    stem = pathlib.Path(src).stem
    files = {f"{layout}-{mode}": f"assets/shots/{SHOT_SET}/{stem}--{layout}-{mode}.webp"
             for layout in ("mobile", "desktop") for mode in ("light", "dark")}
    if not all((ROOT / name).is_file() for name in files.values()):
        file = f"assets/shots/{src}"
        return f'<figure><img src="{file}" {shot_dimensions(file)} alt="{html.escape(alt)}" loading="lazy"></figure>'
    descriptions = {"mobile": mobile_alt or alt, "desktop": desktop_alt or alt}
    def pair(layout):
        desc = html.escape(descriptions[layout], quote=True)
        images = []
        for mode in ("light", "dark"):
            file = files[f"{layout}-{mode}"]
            images.append(f'<img class="shot-{mode}" src="{file}" {shot_dimensions(file)} alt="{desc}" loading="lazy">')
        return "".join(images)
    def full(layout):
        return (f'<p class="shot-full"><a class="shot-light" href="{files[f"{layout}-light"]}">Open full-size screenshot</a>'
                f'<a class="shot-dark" href="{files[f"{layout}-dark"]}">Open full-size screenshot</a></p>')
    return (f'<figure class="guide-shot">'
            '<div class="shot-toggle" role="group" aria-label="Screenshot view">'
            '<button type="button" data-shot-view="mobile" aria-pressed="false">Mobile</button>'
            '<button type="button" data-shot-view="desktop" aria-pressed="true">Desktop</button>'
            '</div>'
            f'<div class="shot-mobile">{pair("mobile")}{full("mobile")}</div>'
            f'<div class="shot-desktop">{pair("desktop")}{full("desktop")}</div>'
            '</figure>')

def steps(items):
    return "<ol class=\"steps\">\n" + "\n".join(f"<li>{i}</li>" for i in items) + "\n</ol>"

def tip(text):
    return f'<aside class="tip"><strong>Good to know:</strong> {text}</aside>'

def warn(text):
    return f'<aside class="warn"><strong>Not yet:</strong> {text}</aside>'

PAGES = {}

PAGES["index.html"] = dict(
    title="Welcome",
    desc="The user guide for the Colourstrings Music School staff and parent portal.",
    body=f"""
<h1>Welcome to the Portal guide</h1>
<p class="lede">This guide shows you how to use the Colourstrings Music School portal, screen by screen: taking registers, reporting absences, messaging families, writing reports and more.</p>
<h2>Pick who you are</h2>
<div class="cards">
  <a class="card" href="teacher-register.html"><h3>Teachers</h3><p>Registers, lesson notes, your timetable, reports and messages.</p></a>
  <a class="card" href="office-dashboard.html"><h3>The office</h3><p>Registers across the school, people and roles, onboarding, rooms and the activity log.</p></a>
  <a class="card" href="parent-home.html"><h3>Parents and carers</h3><p>Your child's lessons, attendance, reports, absence reports and messages.</p></a>
</div>
<h2>Try the portal</h2>
<p>You can <a href="{PORTAL_EXPLORE}">explore the portal without signing in</a>: choose Teacher, Office, Finance, Parent or Admissions. This access is not connected to school records.</p>
<h2>How this guide works</h2>
{steps([
  "Use Menu to choose a chapter, then use In this chapter or Search to find a task.",
  "Follow the numbered steps. Screenshots show exactly what you should see.",
  "Anything that is not live yet is listed on the <a href='not-yet-live.html'>Not live yet</a> page, so you never wonder whether you are missing a button.",
])}
{tip('New to the portal? Start with <a href="getting-started.html">Getting started</a>.')}
""")

PAGES["getting-started.html"] = dict(
    title="Getting started",
    desc="How to explore the portal today, use the account menu and dark mode, and what changes when the school goes live.",
    body=f"""
<h1>Getting started</h1>
<p class="lede">Open the Portal without signing in. School accounts and records are not available through this access.</p>
<h2>Explore the portal</h2>
{steps([
  f"Open the <a href='{PORTAL_EXPLORE}'>Explore Colourstrings</a> and choose a role: <strong>Teacher</strong>, <strong>Office</strong>, <strong>Finance</strong>, <strong>Parent</strong> or <strong>Admissions</strong>.",
  "To look around as someone else, open <strong>Switch view</strong> at the top right, then choose <strong>Switch view</strong> in the panel, then choose a role.",
])}
{shot("explore-colourstrings.png", "Explore Colourstrings with Teacher, Office, Finance, Parent and Admissions choices and the User guide link below them")}
<h2>Find a section</h2>
{steps([
  "After choosing a role, choose the <strong>Menu</strong> button (three lines) at the top left, before the school logo. The menu lists sections available to your role and marks your current page. On a short screen, scroll the page to see the rest of the menu.",
  "Choose a section. The list closes and the page opens at full width.",
  "To close the list without changing sections, choose <strong>X</strong>, press <kbd>Escape</kbd> or use Back.",
])}
<p>Where Search is available, choose the magnifying glass at the top of the Menu to open it. You can also use the magnifying glass in the Portal header. On a computer, frequently used sections appear between the school logo and Search.</p>
{shot("section-menu.png", "The Teacher Menu on a phone and on a computer")}
<h2 id="find-a-teacher">Find a teacher</h2>
<p>Open <strong>Teachers</strong> from the Menu in the Teacher, Parent, Finance or Admissions view. In the Office view, choose <strong>People</strong>, then a teacher’s name. From there, choose <strong>Teachers</strong> to open the full directory.</p>
<p>Use <strong>Instrument or class</strong> to filter the directory. Choose <strong>All teachers</strong> to clear the filter.</p>
{shot("teacher-directory.png", "Teachers directory filtered to Piano")}
<p>Choose a teacher to see their teaching areas and email. In the Office view, their staff record shows their status, start date, usual room, roles, and DBS status and check date. It also shows their date of birth, address, mobile, emergency contact, parking details and current pupils, where recorded. Inactive staff stay in People but are not in the Teachers directory.</p>
{shot("teacher-contact.png", "Office view of a teacher contact with email, staff status, personal and parking details, and current pupils")}
<h3 id="message-a-teacher">Message a teacher</h3>
<p>Choose <strong>Message teacher</strong>, check who the message is <strong>To</strong> and <strong>From</strong>, then add a subject and your message. Select a teacher’s name to open their profile. Choose <strong>Save message</strong> to save the message in the Portal. If you close before saving, choose <strong>Resume draft</strong> on the same teacher’s page.</p>
{shot("teacher-contact-message.png", "The teacher message form showing who the message is to and from, the subject, the message and the Save message button")}
<p>Saved messages appear under <strong>Messages</strong> on the teacher’s contact page. In the Parent view, use the existing Messages section for conversations linked to your child.</p>
<h2 id="search-the-portal">Search the Portal</h2>
<p>In the Teacher, Office, Parent or Finance view, choose <strong>Search</strong> (the magnifying glass) at the top. On a computer, search opens in a window with suggested pages for your view. Choose a page or start typing to see matching results. On a phone, Search opens a full-screen panel. Choose one of the suggested pages or tap the field to start typing. Choose <strong>X</strong> to return to your page.</p>
<p>In the Teacher, Office or Parent view, type a teacher or pupil’s name to open their profile. In Teacher, you can search for colleagues and pupils on your register. In Parent, you can search for your children and their teachers. Choose <strong>Back</strong> on the profile to return to your search.</p>
{shot("teacher-people-search.png", "Portal search in Teacher view, showing a teacher found despite a typing mistake")}
<p>In Teacher view, a colleague’s profile shows what they teach and their school email. Choose <strong>Message teacher</strong> to start a message to a colleague you can contact, or <strong>Contact details</strong> to open their contact page.</p>
{shot("teacher-search-profile.png", "Maren Whitlock’s profile opened from Teacher Search, with Cello, school email, Message teacher and Contact details")}
<p>Exact matches appear first. Portal search can also find a name or page when there is a small typing mistake, such as Belmere for Bellmere.</p>
<p>Use the arrow keys and <kbd>Enter</kbd> to choose a result, or press <kbd>Escape</kbd> to close search.</p>
<h2>Switch view and get help</h2>
<p>Choose <strong>Switch view</strong> to change roles. All choices are on one page; on a short screen, scroll the page to see the rest.</p>
{shot("account-menu.png", "The Teacher Switch view panel showing Take a tour and User guide")}
<ul>
  <li><strong>Switch view</strong>: choose Teacher, Office, Finance, Parent or Admissions. In the Teacher view, you can also choose another teacher.</li>
  <li><strong>Take a tour</strong> &mdash; a quick guided look at the controls. Nothing you press changes a record.</li>
  <li>On the Explore landing page, choose <strong>User guide</strong> below the role choices. In Teacher, Office and Parent, <strong>User guide</strong> opens this guide from the Switch view panel. In Admissions, it opens the <a href="{PORTAL_ADMISSIONS_GUIDE}">Admissions guide</a> in the same tab. For Finance, use <a href="office-finance.html">Finance: invoices and reminders</a> here.</li>
  <li>On the Admissions board, choose <strong>Move</strong> to see the available actions. On a phone, the lane heading supplies the stage unless the card has a more specific status. A short received date appears on the card. Open the application for its reference and full received date.</li>
</ul>
<h2>Dark mode and notifications</h2>
<ul>
  <li>On the Explore landing page, use the sun or moon in the header. After choosing a role, use <strong>Menu</strong> and select the sun or moon beside the close button. On a computer, the theme button is also in the Portal header. The Portal remembers your choice.</li>
  <li>Staff see a bell with notifications, for example when a parent reports an absence.</li>
</ul>
<h2>When the school goes live: signing in</h2>
<p>Today there is nothing to sign into. When the portal goes live for the school, teachers, office staff, parents and carers will each sign in with their own account, and this guide will walk through it step by step. School records are not available through the Explore page.</p>
""")

PAGES["teacher-register.html"] = dict(
    title="Take a register",
    desc="How teachers mark present, late, absent, cancelled and N/A, and finish a day's register.",
    body=f"""
<h1>Take a register</h1>
<p class="lede">Your register lists every lesson you teach that day, in time order. Mark each pupil as you go, or all at once.</p>
<h2>Open the register</h2>
{steps([
  f"Open the portal as a teacher (choose <strong>Teacher</strong> on the <a href='{PORTAL_EXPLORE}'>explore page</a>) and choose <strong>Register</strong> in the menu. Today's register opens straight away.",
  "Use the date chips at the top to move between days. <strong>Earlier</strong> shows days you still need to finish; future days are marked <strong>Future</strong>.",
])}
{shot("teacher-register.png", "A teacher's register for Saturday 12th December, with a row per lesson")}
<h2>Mark a pupil</h2>
{steps([
  "Choose the status button on the pupil's row (it starts as <strong>Not marked</strong>).",
  "Pick a status: <strong>Present</strong>, <strong>Late</strong>, <strong>Absent</strong>, <strong>Cancelled&hellip;</strong> (the lesson is not happening) or <strong>N/A</strong>.",
  "Attendance marks update straight away. <strong>Cancelled&hellip;</strong> opens a review with that lesson selected; it does not cancel anything until you confirm.",
])}
{shot("register-status.png", "The status choices for a lesson: Present, Late, Absent, Cancelled and N/A")}
<h2>Mark everyone present at once</h2>
{steps([
  "Choose <strong>All present for the day</strong> at the top right.",
  "Only unmarked lessons that are still going ahead are set to Present. Cancelled lessons and marks you already entered stay as they are. The button is hidden if there is nothing left to mark.",
])}
<h2 id="add-or-cancel-a-lesson">Add or cancel a lesson</h2>
<ul>
  <li><strong>Add a lesson</strong> records an extra lesson on that day.</li>
  <li><strong>Cancel a lesson</strong> lets you choose one lesson, one class if it meets that day, or all lessons on the date. Review the selection before confirming. If you choose a class, check its full name on the confirmation. Parents can see the reason if you add one.</li>
</ul>
{shot("register-cancel-review.png", "Confirmation for all lessons on the selected date, with Back to edit and Cancel all lessons") }
{tip("Group lessons (like choirs) appear as one row showing how many pupils are in the group. Open the row to mark each pupil.")}
""")

PAGES["teacher-notes.html"] = dict(
    title="Lesson notes and emailing parents",
    desc="How to save a lesson note or a message for a pupil’s family from the register.",
    body=f"""
<h1>Lesson notes and emailing parents</h1>
<p class="lede">Use <strong>Note</strong> to write up a lesson or <strong>Email</strong> to open a message for the household. Neither action contacts a family from Explore.</p>
<h2>Write a lesson note</h2>
{steps([
  "On the pupil's row, choose <strong>Note</strong>.",
  "Write what you covered and what they should practise.",
  "Leave <strong>Visible to parents in their portal</strong> on if parents should read it, or switch it off for a private note.",
  "Choose <strong>Save note</strong>.",
])}
{shot("note-dialog.png", "The lesson note box with the Visible to parents switch")}
<h2>Email a pupil's parents</h2>
{steps([
  "On the pupil's row, choose <strong>Email</strong>.",
  "Write the message, then choose <strong>Save message</strong>. The household is shown in the message but does not receive it.",
])}
{tip("You never need to know or type a parent's email address &mdash; the portal addresses the message to the household for you. For wider messages, see <a href='teacher-messages.html'>Messages</a>.")}
{warn("Messages saved through Explore stay in the browser. Nothing is delivered.")}
""")

PAGES["teacher-timetable.html"] = dict(
    title="Your timetable",
    desc="How teachers see their classes, lesson dates and rooms.",
    body=f"""
<h1>Your timetable</h1>
<p class="lede">Timetable shows your weekly classes on the left and your lesson dates for the term on the right, with rooms.</p>
{steps([
  "Choose <strong>Timetable</strong> in the menu.",
  "The <strong>Classes</strong> list shows every class and lesson you teach, in time order. Choose one for its details.",
  "The <strong>Lesson dates</strong> table shows each teaching date, its times, the room and the status. <strong>Lesson day</strong> marks today; <strong>Past</strong> marks days gone by.",
  "A room shown as <em>expected</em> is the usual room and may still change. Term breaks appear in the list with a note.",
])}
{shot("teacher-timetable.png", "A teacher timetable with classes on the left and lesson dates on the right")}
""")

PAGES["teacher-reports.html"] = dict(
    title="End-of-year reports",
    desc="How teachers write and edit end-of-year reports for their pupils.",
    body=f"""
<h1>End-of-year reports</h1>
<p class="lede">Reports lists every pupil you teach and whether their report is written, so you can work through them one by one.</p>
{steps([
  "Open <strong>Notes</strong> (on a phone, choose <strong>Menu</strong> first). The report card appears when the office opens the round for writing. It is hidden in the default Off state.",
  "Open the report round (for example <strong>End of year reports 2026</strong>) to see your pupil list and how many you have written.",
  "Choose <strong>Write report</strong> next to a pupil, write your report and save.",
  "Come back any time with <strong>Edit report</strong> until reports are published.",
])}
<p class="tip">This older screenshot illustrates an open report round. It does not show the current menu or the default Off state.</p>
{tip("The heading keeps a running count (for example 4 of 24 written), so you always know how much is left.")}
""")

PAGES["teacher-messages.html"] = dict(
    title="Messages",
    desc="How teachers save messages for selected pupils or groups of families.",
    body=f"""
<h1>Messages</h1>
<p class="lede">Messages is for more than one household: a whole class, picked pupils, or every family in your department.</p>
<h2>Save a message</h2>
{steps([
  "Choose <strong>Messages</strong> in the header, then <strong>New message</strong>.",
  "Choose <strong>Choose recipients</strong> and select the recipients.",
  "Add a subject and write your message. Use the toolbar for bold, italic, lists and links.",
  "Choose <strong>Save message</strong> to keep the message in this browser. Nothing is sent.",
])}
{shot("message-composer.png", "The new message box with recipients, subject, message and formatting toolbar")}
{shot("recipient-picker.png", "The recipient picker with All Piano families and individual pupil checkboxes")}
<ul>
  <li>Drafts stay in this browser so you can return to an unfinished message.</li>
  <li>Saved messages appear in your Messages list. The recipients shown there are not notified.</li>
</ul>
{warn("Messages saved through Explore stay in the browser. Nothing is delivered.")}
""")

PAGES["office-dashboard.html"] = dict(
    title="The office dashboard",
    desc="What the office home screen shows: registers to finish, absences, cancellations and emails.",
    body=f"""
<h1>The office dashboard</h1>
<p class="lede">The office home page answers &ldquo;what needs my attention today?&rdquo; at a glance.</p>
{steps([
  f"Open the portal as the office (choose <strong>Office</strong> on the <a href='{PORTAL_EXPLORE}'>explore page</a>). The dashboard opens straight away.",
  "The four cards at the top count today's registers done, absences reported by parents, cancelled dates and emails logged.",
  "Below, <strong>Registers still to finish</strong> lists each teacher and how far they have got. Choose a teacher's name to open their profile, or <strong>Open registers</strong> to see the registers overview.",
])}
{shot("office-home.png", "The office dashboard with stat cards and registers still to finish")}
""")

PAGES["office-registers.html"] = dict(
    title="Registers overview",
    desc="How the office watches every register across the school, live.",
    body=f"""
<h1>Registers overview</h1>
<p class="lede">Registers shows every class register for the day across the whole school, updating live as teachers mark.</p>
{steps([
  "Choose <strong>Registers</strong> in the office menu.",
  "Use the status filters &mdash; <strong>Live</strong>, <strong>All</strong>, <strong>Incomplete</strong>, <strong>Complete</strong> &mdash; to focus on what is still open.",
  "Narrow down by teacher or by department with the filter lists.",
])}
{shot("office-registers.png", "The office registers overview with status, teacher and department filters")}
<h2>Open a teacher profile</h2>
<p>Choose a teacher's name in the results, or choose the profile link below a teacher list. The profile shows their classes and, for the Office, their staff record and current pupils. Choose a pupil's name to open their profile. Choose <strong>Back</strong> to return to where you were without losing your register filters.</p>
{shot("office-teacher-profile.png", "Idris Bellmere's profile opened from the Registers overview")}
<h2>Fix a past register</h2>
{steps([
  "Open <strong>Edit a past register</strong> on the right.",
  "Pick the teacher and the date, then choose <strong>Open register to edit</strong> and make the correction.",
])}
{tip("Departments show their head (for example Piano, head: department lead), which helps you chase the right person.")}
""")

PAGES["office-people.html"] = dict(
    title="People and roles",
    desc="How the office sees and edits the roles each person holds.",
    body=f"""
<h1>People and roles</h1>
<p class="lede">People lists everyone on the portal and the roles they hold: Teacher, Office, Director, Parent and Head of Department titles.</p>
{steps([
  "Choose <strong>People</strong> in the office menu.",
  "Each row shows the person's roles as pills &mdash; one person can hold several at once, like a teacher who is also a parent.",
  "Where <strong>Edit roles</strong> is available, use it to change what someone can do.",
  'In Staging, choose a teacher’s name to see their staff record. Inactive teachers are marked <strong>Inactive</strong>. They stay in People, but cannot receive a <a href="getting-started.html#message-a-teacher">new message</a>.',
  "In the pupil list, choose a pupil’s name to open their page. Use Back to return to People.",
])}
{shot("office-people.png", "Office People with role and inactive staff labels and the Add pupil and Add teacher buttons")}
<h2 id="add-pupil-or-teacher">Add a pupil or teacher in Explore</h2>
<p>From <strong>People</strong>, choose <strong>Add pupil</strong> or <strong>Add teacher</strong>. Fill in the form and choose <strong>Save pupil</strong> or <strong>Save teacher</strong>. The new entry stays in this browser and does not create a school record or invite anyone. Use <strong>Cancel</strong> if you only want to look at the form.</p>
""")

PAGES["office-onboarding.html"] = dict(
    title="Onboarding and invites",
    desc="Onboarding and invites are not available through Explore.",
    body=f"""
<h1>Onboarding and invites</h1>
<p class="lede">Onboarding and invites are not available through Explore. You cannot create an account or send an invite here.</p>
""")

PAGES["office-rooms.html"] = dict(
    title="Rooms",
    desc="How the office sets the room for every lesson each week.",
    body=f"""
<h1>Rooms</h1>
<p class="lede">Rooms sets where every lesson happens, week by week. Teachers and parents then see the room on their timetables.</p>
{steps([
  "Choose <strong>Rooms</strong> in the office menu.",
  "Pick the lesson date at the top.",
  "Edit the <strong>Room</strong> field for the teacher shown in that row. The teacher’s name opens their staff profile.",
  "Choose <strong>Groups</strong> to put one class in a different room when needed.",
  "Choose <strong>Save</strong> when you are done.",
])}
{shot("office-rooms.png", "Room assignments with Room and Teacher columns")}
""")

PAGES["office-activity.html"] = dict(
    title="Activity log",
    desc="How the office sees who did what across the portal.",
    body=f"""
<h1>Activity log</h1>
<p class="lede">Activity is the portal's paper trail: registers, cancellations, absences, notes, room changes, messages, invites and more, newest first.</p>
{steps([
  "Choose <strong>Activity</strong> in the office menu.",
  "Filter by <strong>type</strong> (registers, emails, invites and so on), by <strong>who</strong> (office, teachers, parents) and by date.",
  "Each entry says what happened, who did it and when.",
])}
{shot("office-activity.png", "The activity log filters for type, who and dates")}
""")

PAGES["office-reports.html"] = dict(
    title="Reports progress",
    desc="How the office tracks end-of-year reports across every teacher.",
    body=f"""
<h1>Reports progress</h1>
<p class="lede">The office Reports screen shows how the whole school's end-of-year reports are coming along.</p>
{steps([
  "Open <strong>Notes</strong> in the Office view (on a phone, choose <strong>Menu</strong> first). Find <strong>End of year reports</strong>. Check whether the round is <strong>Off</strong> or open.",
  "See the stage of the round and the total written. The <strong>Off / Writing / Published</strong> switch controls the round: Writing while teachers write, Published to change the report stage in this browser. Nothing is sent to families.",
  "Each teacher has their own count, so you can see who needs a reminder.",
  "Open <strong>Read reports</strong> to read what has been written.",
])}
<p class="tip">The older screenshot below illustrates report progress, not the current Notes layout.</p>
""")

PAGES["parent-home.html"] = dict(
    title="Home and reporting an absence",
    desc="How parents see next lessons and report an absence.",
    body=f"""
<h1>Home and reporting an absence</h1>
<p class="lede">Home shows your children's next lessons and any absences recorded in this browser.</p>
<h2>See next lessons</h2>
{steps([
  f"Open the portal as a parent (choose <strong>Parent</strong> on the <a href='{PORTAL_EXPLORE}'>explore page</a>). Home opens on its own.",
  "If you have more than one child, use the child chips at the top (<strong>All children</strong> or one child's name) to filter everything you see. Your choice follows you across sections.",
])}
{shot("parent-home.png", "The parent home page with next lessons and child chips")}
<h2>Open a family profile</h2>
<p>Choose your name on Home to see your family's pupils. Choose a pupil to see their teachers and lessons. A teacher's name opens their profile. Choose <strong>Back</strong> to return to the page and link you started from.</p>
{shot("parent-profile.png", "A parent profile showing the pupils in that family")}
<h2>Report an absence</h2>
{steps([
  "Choose <strong>Report an absence</strong>.",
  "Tick the child (or children) who will be away.",
  "Tick every date they will miss.",
  "Add a reason if you like, then choose <strong>Save absence report</strong>.",
])}
{shot("absence-dialog.png", "The report an absence box with child and date tick boxes")}
{tip("The absence appears under Coming up in this browser. No notification is sent to the teacher or office.")}
""")

PAGES["parent-timetable.html"] = dict(
    title="Timetable",
    desc="How parents see lesson dates, teachers and rooms for the term.",
    body=f"""
<h1>Timetable</h1>
<p class="lede">Timetable shows every class your children take and all their lesson dates for the term, with teachers and rooms.</p>
{steps([
  "Choose <strong>Timetable</strong> in the menu.",
  "The <strong>Classes</strong> list shows each child's classes; use the child chips to focus on one child.",
  "The table lists each date with the lesson, the teacher and the room. <strong>Lesson day</strong> is today; rooms marked <em>expected</em> are the usual rooms and may still change.",
])}
{shot("parent-timetable.png", "The parent timetable with classes and a table of lesson dates")}
""")

PAGES["parent-register.html"] = dict(
    title="Attendance",
    desc="How parents see their child's attendance, term by term.",
    body=f"""
<h1>Attendance</h1>
<p class="lede">Register shows your child's attendance record for each class: every date, its status, and the term's totals.</p>
{steps([
  "Choose <strong>Register</strong> in the menu.",
  "Pick a term at the top (Autumn, Spring, Summer or the whole year).",
  "Each class shows its totals: lessons, attended, late, absent and the attendance percentage.",
  "The list below shows every date. <strong>Pending</strong> means the teacher has not confirmed that day's register yet; <strong>Cancelled</strong> dates show the reason.",
])}
{shot("parent-register.png", "A child's register with totals and a date-by-date list")}
""")

PAGES["parent-reports.html"] = dict(
    title="Reports",
    desc="How parents read their children's end-of-year reports.",
    body=f"""
<h1>Reports</h1>
<p class="lede">Reports collects every report the school has published for your children, year by year.</p>
{steps([
  "Choose <strong>Reports</strong> when it appears for your family (under the <strong>menu button</strong> on a phone). It is available only if there is a report you can read.",
  "Reports are grouped by year. Each one names the child, the class and the teacher.",
  "Use the child chips to read one child's reports at a time.",
])}
<p class="tip"><strong>Reports</strong> appears only when there are reports to show.</p>
""")

PAGES["parent-messages.html"] = dict(
    title="Messages",
    desc="How parents save messages and replies in their household view.",
    body=f"""
<h1>Messages</h1>
<p class="lede">Messages lists threads for your household. Messages and replies saved through Explore stay in this browser. No recipient is notified.</p>
<h2>Reply to a message</h2>
{steps([
  "Choose <strong>Messages</strong> in the menu. Each thread shows who it is from and which child it is about.",
  "Choose <strong>Reply</strong> under the thread, write your reply, then choose <strong>Save reply</strong>. The reply appears in the same thread in this browser.",
])}
<h2>Start a new message</h2>
{steps([
  "Choose <strong>New message</strong>.",
  "Pick the teacher in the <strong>To</strong> list &mdash; the teachers of your children's classes are there.",
  "Add a subject and your message, then choose <strong>Save message</strong>. The message appears in your household view in this browser.",
])}
<h2 id="from-a-teacher-profile">From a teacher profile</h2>
<p>Open a teacher’s name. Choose <strong>Message teacher</strong> to open a message with the teacher selected, or <strong>Contact details</strong> to see their contact page.</p>
{shot("parent-teacher-profile.png", "Nell Wrenford’s Parent profile with a speech-bubble icon on Message teacher and a contact-card icon on Contact details")}
{warn("Nothing is delivered to the school or an actual recipient. Other Portal views in this browser may show saved activity.")}
""")

PAGES["teacher-invoices.html"] = dict(
    title="Try a sample staff invoice",
    desc="Add a sample invoice to the review queue in this browser.",
    body=f"""
<h1>Try a sample staff invoice</h1>
<p class="lede">Open Staff invoice from Teacher Home. The sample stays in this browser and is not sent to Finance.</p>
{steps([
  f"Open the <a href='{PORTAL_EXPLORE}'>Portal</a> and choose <strong>Teacher</strong>.",
  "On <strong>Home</strong>, scroll to <strong>Staff invoice</strong>. Choose a <strong>Pay period</strong>.",
  "Choose <strong>Add sample</strong> and note the reference in the confirmation. There is no file to upload.",
  "To see the sample invoice in the review queue, go back to the chooser and select <strong>Finance</strong> in the same browser. See <a href='office-finance.html#staff-invoices'>Review staff invoices</a>.",
])}
{shot("teacher-staff-invoice.png", "Staff invoice on Teacher Home showing the browser-only notice, pay-period choice and Add sample button")}
""")

PAGES["office-finance.html"] = dict(
    title="Finance: invoices and reminders",
    desc="Review staff invoices, check instalments and record a reminder in this browser.",
    body=f"""
<h1>Finance: invoices and reminders</h1>
<p class="lede">Open the <a href="{PORTAL_EXPLORE}">public portal</a> and choose <strong>Finance</strong> to review invoices or prepare a reminder. Nothing is sent or paid, and changes stay in this browser.</p>
<h2 id="staff-invoices">Review staff invoices</h2>
{steps([
  "Open <strong>Staff invoices</strong> (under the <strong>menu button</strong> on a phone). Set <strong>Show pay period</strong> to the period the teacher selected.",
  "Find the invoice using its reference. Open the PDF to check it is the right invoice. Invoice PDFs are marked <strong>Not a payment request. Do not pay.</strong>",
  "Choose <strong>Start review</strong>, then <strong>Mark reviewed</strong>. The status and PDF are still available after reloading in the same browser.",
])}
{shot("finance-review.png", "The Staff invoices section showing the pay-period filters and review queue")}
{tip("Marking an invoice reviewed does not approve or make a payment.")}
<p>Choose <strong>Menu</strong> at the top left to see every Finance section. Choose a section to open it, or use <strong>X</strong>, <kbd>Escape</kbd> or Back to stay where you are. On a computer, some Finance sections are also in the header.</p>
{shot("finance-sections.png", "Finance section navigation", mobile_alt="Phone: Finance sections in the full-screen Menu", desktop_alt="Desktop: Finance sections in the centred Menu")}
<h2 id="payment-exceptions">Filter payment exceptions</h2>
<p>Open <strong>Payment exceptions</strong> (under the <strong>menu button</strong> on a phone). Choose <strong>Unmatched</strong>, <strong>Possible duplicate</strong> or <strong>Returned</strong> to narrow the list. Choose <strong>All exceptions</strong> to see it all again. On a phone, open a row to see its bank reference and date.</p>
{shot("finance-exceptions.png", "Payment exceptions with the Returned filter selected and one matching result")}
<h2 id="family-balances">Check instalments and prepare a reminder</h2>
<h3 id="finance-family-profile">Open a pupil from the family account</h3>
<p>Choose a family or pupil name to see their Finance profile. The family account shows each pupil as a separate link, with invoice references and amounts aligned on the right. Choose <strong>Back</strong> to return to the family account, then back to the same results or invoice. The profile shows Finance information only.</p>
{shot("finance-family-profile.png", "The Glenmere family Finance account with separate Lyra and Otis links and amounts aligned on the right")}

<p>Search by family name or invoice reference. Choose a status to narrow the list. On a phone, <strong>Totals</strong> sits beside the status control and opens below it.</p>
{shot("finance-controls.png", "Family balances search and status controls", mobile_alt="Phone: search above the status menu and collapsed Totals button", desktop_alt="Desktop: search and status controls above the totals summary and invoice cards")}
<p><strong>Due now</strong> is the amount due at the moment. <strong>Outstanding in total</strong> can include later instalments. <strong>Credit balance</strong> is a separate status. On a phone, open <strong>Totals</strong> for the combined amounts for the invoices in the filtered list.</p>
{steps([
  "Open <strong>Family balances</strong> and find an invoice, such as <strong>EX-104</strong>. On a phone, open the invoice row first. Choose <strong>Open reminder</strong> when it is available.",
  "Expand <strong>Instalments and matched payments</strong> to see what is due now, what is due later and which payments have been matched.",
  "Choose <strong>Prepare reminder</strong>, choose a contact, write the draft and optionally attach the invoice.",
  "Choose <strong>Save reminder</strong>. Nothing is sent.",
])}
<h2 id="deposits">Deposits</h2>
<p>Choose <strong>Deposits</strong> to see the deposit total and what was invoiced, covered by a bursary, held or still outstanding for each pupil. On a phone, tap the pupil’s row for the full breakdown. <strong>Deposit transactions</strong> lists the recorded activity. This page is for review only: decisions about held funds or refunds are made outside it.</p>
<h2 id="extras-invoices">Extras invoices</h2>
<p>Choose <strong>Extras invoices</strong> to see the family, pupil, item, amount and whether each extra is marked for the next invoice or has already been added. On a phone, open the row for the full details. <strong>Extra amount</strong> is the value of the item, not the total of a linked invoice. Use <strong>Preview invoice PDF</strong> to inspect the example. You cannot add or change extras from this view.</p>
<h2 id="bursary-report">Bursary report</h2>
<p>Choose <strong>Bursary report</strong> and select a <strong>Year</strong> to see the number of awards, their combined total and the amount and note for each award. This is a review page. Trustees approve awards outside it.</p>
""")

PAGES["parent-invoices.html"] = dict(
    title="View invoices",
    desc="Read invoices and save a question in this browser.",
    body=f"""
<h1>View invoices</h1>
<p class="lede">The Parent view shows invoices and their payment status. No payment can be taken.</p>
{steps([
  f"Open the <a href='{PORTAL_EXPLORE}'>Portal</a> and choose <strong>Parent</strong>, then <strong>Invoices</strong>.",
  "Choose an invoice to see what is due now or whether it is paid. On a phone, open <strong>Details</strong> to see the breakdown.",
  "Choose <strong>Ask Finance</strong> to try writing a question about the invoice. <strong>Save message</strong> keeps it in this browser and does not notify Finance.",
])}
{shot("parent-billing.png", "A Parent invoice showing the amount due, Details and Ask Finance")}
""")

PAGES["not-yet-live.html"] = dict(
    title="Not live yet",
    desc="What the portal does not do yet, so you are not looking for buttons that are not there.",
    body=f"""
<h1>Not live yet</h1>
<p class="lede">The portal is being built piece by piece. These things are coming but are not in the portal yet, so you will not find buttons for them.</p>
<ul>
  <li><strong>Real email.</strong> Messages are written and recorded in the portal, but no email is sent yet.</li>
  <li><strong>School accounts and records.</strong> The Explore page is not connected to school accounts or pupil records.</li>
  <li><strong>Billing and payments.</strong> The <a href="parent-invoices.html">Parent</a> and <a href="office-finance.html">Finance</a> views do not issue invoices or take payments.</li>
  <li><strong>Teacher-to-teacher messages.</strong> The Explore page does not deliver messages to other teachers.</li>
</ul>
<p>When any of these goes live, this guide gets a new page for it and this list shrinks.</p>
{tip("Something you expected is not on this list and not in the guide? Tell the office and they will pass it on.")}
""")

def main():
    (ROOT / "assets" / "shared-navigation.js").write_bytes(PANEL_SOURCE.read_bytes())
    for name, page in PAGES.items():
        local_title, local_nav = local_links(name)
        out = PAGE.format(
            stamp=STAMP,
            portal_explore=PORTAL_EXPLORE,
            title=html.escape(page["title"]),
            desc=html.escape(page["desc"]),
            home_current=' aria-current="page"' if name == 'index.html' else '',
            shortcuts=top_links(name),
            menu=top_links(name, menu=True),
            local_title=local_title,
            local_nav=local_nav,
            breadcrumb=breadcrumb(name),
            body=page["body"],
        )
        (ROOT / name).write_text(out, encoding="utf-8")
    import json
    (ROOT / "assets" / "search-index.js").write_text(
        "window.GUIDE_INDEX = " + json.dumps(search_index()) + ";\n", encoding="utf-8")
    print(f"wrote {len(PAGES)} pages")

if __name__ == "__main__":
    main()
