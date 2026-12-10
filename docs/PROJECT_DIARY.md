# Project diary

## 10 December 2026 · Teacher demo

Added four editable expense presets drawn from the existing viva guide and a review-status selector for the latest 100 records. Presets require an explicit save. Editing an existing record hides the presets. Signing out resets the filter. Moved the two existing threshold values into named constants so a student can change the comparison and its explanation together. Added examples of live HTML, CSS and JavaScript changes to the viva guide.

Verification used Node 24, a fresh loopback MongoDB Community 7.0.26 data directory and synthetic accounts. Final results:

- `npm test` passed 9 of 9, including equality and one-paise-below cases for both thresholds.
- `npm run test:integration` passed 1 of 1 end-to-end REST tests. It checked another account could neither list, edit nor delete the first student's transaction.
- Headless Chromium completed one local browser rehearsal: register, fill and explicitly save four presets, filter and edit the flagged expense, review it on Overview, find it under Reviewed flags, delete it, sign out and sign back in. Three expenses remained. Desktop viewport was 1280 × 900. At 390 × 844 the transaction screen had no horizontal overflow.
- `git diff --check` passed. The public health endpoint returned `{"status":"ok"}`. The public service received only a read-only health request.

The browser rehearsal covered the transaction demonstration. Scanner, planning and tools were exercised through the API suite only. The historical four-rule acceptance criteria could not be recovered from the shared link. Existing stored records require no migration.
