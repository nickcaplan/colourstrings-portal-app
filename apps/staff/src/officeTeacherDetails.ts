import { esc, fmtDate, type MockStore } from '@cms/core';

export function officeTeacherDetails(record: ReturnType<MockStore['teacherOfficeRecord']>, pupilLink: (p: {id:string;name:string}) => string) {
  if (!record) return '';
  const date = (iso: string) => `<time datetime="${esc(iso)}">${esc(fmtDate(iso, { year: true }))}</time>`;
  const fact = (label: string, value?: string) => `<div><dt>${esc(label)}</dt><dd>${value || 'Not recorded'}</dd></div>`;
  const text = (value?: string) => value ? esc(value) : '';
  const address = record.address ? [...record.address.lines, record.address.town, record.address.county, record.address.postcode].filter(Boolean).map(esc).join('<br>') : '';
  return `<section class="teacher-contact-section" aria-labelledby="teacher-office-record"><h2 id="teacher-office-record">Staff record</h2>
    <dl class="teacher-contact-facts teacher-contact-grid">
      ${fact('Staff status', record.active ? 'Active' : 'Inactive')}
      ${fact('Started', record.started ? date(record.started) : undefined)}
      ${fact('Usual room', text(record.room))}
      ${fact('Roles', text(record.roles.join(', ')))}
      ${fact('DBS status', text(record.dbs.status))}
      ${fact('DBS check date', record.dbs.checked ? date(record.dbs.checked) : undefined)}
    </dl></section>
    <section class="teacher-contact-section" aria-labelledby="teacher-office-contact"><h2 id="teacher-office-contact">Personal details</h2>
      <dl class="teacher-contact-facts teacher-contact-grid">
        ${fact('Date of birth', record.dob ? date(record.dob) : undefined)}
        ${fact('Mobile', text(record.mobile))}
        ${fact('Address', address)}
        ${fact('Emergency contact', record.emergency ? [record.emergency.name, record.emergency.relationship, record.emergency.phone].map(esc).join('<br>') : undefined)}
      </dl></section>
    <section class="teacher-contact-section" aria-labelledby="teacher-office-parking"><h2 id="teacher-office-parking">Parking</h2>
      <dl class="teacher-contact-facts teacher-contact-grid">${fact('Registration', text(record.car?.registration))}${fact('Make', text(record.car?.make))}${fact('Model', text(record.car?.model))}${fact('Colour', text(record.car?.colour))}</dl>
    </section>
    <section class="teacher-contact-section" aria-labelledby="teacher-office-pupils"><h2 id="teacher-office-pupils">Current pupils</h2>
      ${record.pupils.length ? `<ul>${record.currentPupils.map(pupil => `<li>${pupilLink(pupil)}</li>`).join('')}</ul>` : '<p>No current pupils.</p>'}
    </section>`;
}
