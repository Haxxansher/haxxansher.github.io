# Client platform

Booking, client sign-in, portal and office dashboard. Design: `ARCHITECTURE.md`. Interface between pages and server: `API.md`.

- Tests: `npm ci && npm test` (needs Postgres installed). Whole journey in a browser: `python3 test/journey.py`.
- Try it locally: `npm run dev`, then http://localhost:8890/set-password/ with the code `test-setup-code-0001`. Nothing is kept.
- Hosting: the Netlify project `rai-hassan-client-office`, base directory `platform`.

First start: in the project's environment variables set `OFFICE_SETUP_CODE` (a random code of 16 characters or more), deploy, open `/set-password/`, make the office account, then remove the code. In the dashboard set your hours and payment details, and import your Register backup.
Optional email reminders: `RESEND_API_KEY` and `MAIL_FROM`.
