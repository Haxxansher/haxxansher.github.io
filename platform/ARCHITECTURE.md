# Legal platform: design

## Two parts
| Part | Where | Holds |
|---|---|---|
| Public website (this repository's root) | GitHub Pages | Practice pages, articles, property calculator. No visitor data. |
| Client platform (`platform/`) | Its own Netlify project | Booking, sign-in, client portal, office dashboard. Netlify Database (Postgres) for records, Netlify Blobs for files. |

The website stays static, fast and searchable. Everything private is on the platform, behind one API with one set of access rules.

## Who sees what
| | Visitor | Client | Office |
|---|---|---|---|
| Free times, send a booking request | yes | yes | yes |
| Own cases, hearing dates, updates, files, fees | no | own only | all |
| Office notes, leads, other clients, activity log | no | never | yes |

Rules, enforced on the server in `src/access.mjs` and in every query:
1. A client route always filters by the signed-in user's id. An id that belongs to somebody else gives 404, the same as one that does not exist.
2. `/api/office/*` needs the office role. The router checks this before any handler runs.
3. `cases.office_note`, `bookings.office_note` and the conflict check never leave office routes.
4. Files are never public. Each download passes the same check and is written to the activity log.

## Sign-in
- Nobody can register. The office adds a client, and gets a one-time link (72 hours) to send on WhatsApp. The client opens it and chooses a password. A forgotten password works the same way, so no email service is needed.
- Passwords: scrypt, 12 characters or more. Sessions: random token in an HttpOnly cookie, only its hash in the database, ended at once by sign-out, a new password or disabling the user. Office 12 hours, client 7 days.
- Tries are limited for each account from each connection, so a stranger cannot lock the owner out, with a wide limit for each account over all.
- Anyone signed in can change their password, which signs out their other devices.
- The first office user is made at `/set-password/` with `OFFICE_SETUP_CODE`, which stops working once an office user exists. If the office is ever locked out, set `OFFICE_RESET_CODE` (16 characters or more, a new one each time) in the hosting settings, use the same page, then remove it.

## Request to paid consultation
request → office checks for a conflict, accepts and sets the fee (a booking joins an existing client by phone number only, never by email, and the email typed in a booking is not trusted for reminders until the office adds it) → client gets a one-time link → client pays by transfer and uploads the receipt → office marks it paid → booking confirmed. Nothing is confirmed automatically. No card details are taken.

## Times
Stored as `timestamptz`. Office hours and hearing dates are Lahore (`Asia/Karachi`, UTC+5, no summer time). Visitors see their own time and Lahore time together. A unique index makes a double booking impossible.

## Reminders
A daily job writes one row for each reminder (unique by item and date, so never twice). It shows in the portal and the dashboard, where one tap opens a ready WhatsApp message. Email goes out too when `RESEND_API_KEY` and `MAIL_FROM` are set.

## Live site only
The API answers only on the published site at its main address. Previews and old deploy addresses get 403, because a preview database is a copy of real client data. The daily job also clears unfinished uploads and ended sessions.

## Running costs
The database and AI assistant use Netlify plan credits while active. Files are up to 15 MB each.

## Not included
Online card or wallet payments (needs a merchant account), automatic WhatsApp messages (needs WhatsApp Business API), video calls.
