# Project decisions

- The public Portal uses fictional records. Do not commit school records, local credentials or real school connection settings.
- Production app releases come from checked GitHub main artifacts. Keep PR previews opt-in and publish matching guide updates with user-facing changes.

- The Staging Teachers directory shows each teacher’s instrument or class; the filter matches each subject separately for teachers who teach more than one. The shared contact card shows Email, teaching areas and scoped messages. It never offers a send action.
- In the fictional Staging Office view, the same card shows the start date, roles, usual room, DBS recording status and assigned pupils. The contact link’s role parameter does not grant access to this section. Keep it out of Teacher, Parent, Finance and Admissions. This browser-only prototype is not a production permission model. Real staff or pupil records need server-side access checks; never publish them as client fixtures.

- Keep a trailing link arrow beside the final word, even on narrow screens or at enlarged text sizes. The Rooms editor keeps the arrow inside the profile link and leaves the expected-room hint visible until the field contains a value.

## Important action icons

Important calls to action use a recognisable icon as well as a clear label. Put the icon on the right, using the shared SVG set and the button's own text colour. Let narrow groups wrap as whole buttons rather than leaving an icon on a line of its own. Preserve the label for assistive technology, mark decorative SVGs as hidden from it, and keep the existing focus and touch target. Use the established left arrow for Back. Check the primary flows in light and dark on phone and desktop, including an enlarged-text layout. This applies to Parent, Teacher, Office, Finance, Admissions and the Guide.

Do not use ticks or double ticks to decorate action buttons, including Save and bulk attendance actions. Keep meaningful checkbox and selected-item markers.
