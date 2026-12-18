# Admissions review

Each child has a card. Siblings link to one another but have separate stages and audit logs. Use Move on a card, Next actions inside the application, or drag to an eligible column in the desktop All stages view. A drop opens review; only the confirmation changes the stage. On phones the columns are stacked and can be filtered.

| Current status | Available progression |
| --- | --- |
| New enquiry or Waiting list | Send a trial invitation to enter Trials; send an offer to enter Offers & terms without requiring a trial. A new enquiry can also move to the Waiting list. |
| Trial invited | Mark the trial attended, or mark it missed and return the card to the Waiting list. |
| Trial attended | Send an offer or move back to the Waiting list. |
| Offer made | Send a separate terms reminder without moving the card. Record signed terms only after receipt. The application can still return to the Waiting list before terms are recorded. |
| Terms received | Confirm the Finance handoff. |
| Finance handoff / Ready to enrol | Record Finance clearance first, then confirm enrolment. |
| Any open application | Close or withdraw with a reason. These are terminal and do not send an email. |

Send email shows the recipient, subject, message and stage change before confirmation. A missing address must be added first. The audit log records the action, UK date and time, and a snapshot of the example staff member shown at confirmation. Email entries show Not sent and retain a snapshot of the recipient, subject and text. Example staff are invented and do not represent signed-in users. Entries without an established actor say Actor not recorded. Saved details, stages and audit entries survive refresh in the same browser tab. Use invented details only. The handoff is an indication on the board: it does not create an invoice, request a deposit, send a message or add a pupil.

## Website handoff to decide after review

- Until the new process is approved, keep the existing application link and waiting-list flow. The new website can keep a single editable link to the application form so the site launch and subsequent intake cutover do not have to happen together. Confirm what the public button and application confirmation promise before changing either.
- An interim school-managed spreadsheet can be the one intake queue, provided access is restricted, no report emails include children's details, and the school assigns an owner for checking, correcting, deleting and reconciling rows. Use a stable submission ID, original received time and one child row per application, with explicit household grouping. Do not sync a second editable status column back and forth. Prove the export/import with invented data before any cutover.
- A separate public form with a server-side write-only endpoint can send new submissions to the private staff inbox later. No public read or lookup, one idempotency key per submission, input validation, spam protection, clear failure and retry handling, and delivery confirmation only when the submission is durably accepted. Confirm field list, privacy information, staff access, retention and the incident/recovery process first. Do not route submissions through this review build.

Before launch, confirm terms version/link and how acceptance is matched to the latest offer, exact Finance clearance rules, age and location eligibility, how to handle siblings/contact changes without surname matching, and what to do with the legacy waiting list. No decision on data migration, hosting, email, access, fees, or the separate Martin/Clifford message is implied here.
