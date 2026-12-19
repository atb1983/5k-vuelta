# 5K Verde — Event submission flow

## Roles

- **Field volunteer:** uses `/api/5k-verde/field/*` with the logged-in session cookie; new events stay `pending_review`.
- **Race director:** uses `/api/5k-verde/admin/*` race-director endpoints and publishes new/updated events directly (`published`), except simulated events.
- **Admin:** all race-director capabilities plus admin-only actions (news/team/roster delete, results-notify send, access grants, backup, prune, simulation).

All staff modes authenticate only through the `5kverde_session` cookie. PIN and legacy field-token auth were removed.

## Flow

1. A volunteer, director or admin submits an event with `POST /api/5k-verde/field/events/sync`.
2. The server validates the body with `syncEventSchema`.
3. `syncEventDraft` creates or updates the event record.
4. Volunteers get `pending_review`; directors and admins get `published` directly and recalc stats. An admin correcting an existing public event gets `corrected`.
5. Simulated events always stay `pending_review`. Only an admin can approve them, and only with `confirmSimulated: true` (otherwise `409 SIMULATED_CONFIRMATION_REQUIRED`; a director gets `403 ADMIN_ONLY_SIMULATED`).
6. A director reviews pending events with `GET /api/5k-verde/admin/events/pending`.
7. The director can:
   - approve with `POST /api/5k-verde/admin/events/approve` (status becomes `published`, stats recalc);
   - discard with `POST /api/5k-verde/admin/events/discard` (confirmation required);
   - restore a discarded event with `POST /api/5k-verde/admin/events/restore`.
8. Published or corrected events can be edited with `PUT /api/5k-verde/admin/events/:editionNumber` (admin only).
9. A director can change event status with `PUT /api/5k-verde/admin/event-status` or `PUT /api/5k-verde/admin/events/:editionNumber/status`.
10. Results emails can be previewed by a director via `POST /api/5k-verde/admin/events/notify-results/preview`; sending (`POST /api/5k-verde/admin/events/notify-results`) is admin-only.
11. All admin/director changes write an audit log entry when possible.
