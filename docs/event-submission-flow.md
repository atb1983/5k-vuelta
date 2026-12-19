# 5K Verde — Event submission flow

## Roles

- **Field volunteer:** uses `/api/5k-verde/field/*` with field auth.
- **Race director:** uses `/api/5k-verde/admin/*` endpoints that require race-director auth.
- **Admin:** uses admin-only endpoints such as backup, prune, user access.

## Flow

1. A field volunteer or race director submits an event with `POST /api/5k-verde/field/events/sync`.
2. The server validates the body with `syncEventSchema`.
3. `syncEventDraft` creates or updates the event record.
4. If the submitter lacks race-director rights, the event is stored as `pending_review`.
5. A race director reviews pending events with `GET /api/5k-verde/admin/events/pending`.
6. The race director can:
   - approve with `POST /api/5k-verde/admin/events/approve` (status becomes `published`, stats recalc);
   - discard with `POST /api/5k-verde/admin/events/discard` (confirmation required);
   - restore a discarded event with `POST /api/5k-verde/admin/events/restore`.
7. Published or corrected events can be edited by an admin with `PUT /api/5k-verde/admin/events/:editionNumber`.
8. A race director can change event status with `PUT /api/5k-verde/admin/event-status` or `PUT /api/5k-verde/admin/events/:editionNumber/status`.
9. After publication, results emails can be previewed and sent with `POST /api/5k-verde/admin/events/notify-results/preview` and `POST /api/5k-verde/admin/events/notify-results`.
10. All admin actions write an audit log entry when possible.
