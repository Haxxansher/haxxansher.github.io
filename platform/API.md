# API contract
JSON in and out unless stated. Errors: `{ "error": "code" }`. `date` = "YYYY-MM-DD" (Lahore), `time` = ISO with offset. Dates come out of Postgres as plain strings: select them with `to_char(col,'YYYY-MM-DD')`.
Client routes return only the signed-in person's records and never `office_note`. All `/api/office/*` need the office role (the router checks).

## Account and clients (done: account.mjs, clients.mjs)
- GET /api/me → {user|null} · POST /api/sign-in {login,password} · POST /api/sign-out · POST /api/set-password {token,password} · POST /api/setup {code,name,login,password,lang}
- GET /api/office/clients → {clients:[{id,name,login,phone,email,lang,disabled,active,open_cases}]} (`active` = has chosen a password)
- POST /api/office/clients {name,phone,email,lang} → {client,link} · 409 in_use · PUT /api/office/clients/:id {name,phone,email,lang,disabled} → {client}
- POST /api/office/clients/:id/link → {link} · GET /api/office/activity → {activity:[{id,name,action,item,at}]}

- POST /api/password {current,password} (signed in; 400 wrong_password)

## Settings (settings.mjs)
- GET /api/office/settings → {settings} · PUT /api/office/settings {settings} → {settings}, validated
  settings = {weekly:{"1":[["16:00","19:00"]],...} (ISO weekday 1=Monday..7=Sunday, Lahore time, no overlaps), slot_minutes 15..120, notice_hours 0..168, days_ahead 1..90, closed_dates:[date], payment_en, payment_ur (text shown to clients on how to pay, up to 1000)}
  Default: weekly {} (so booking is closed until the office sets its hours), 30, 24, 30, [], "", "".
- GET /api/payment-details → {payment_en,payment_ur} (signed in)

## Bookings (bookings.mjs)
- GET /api/slots → {open, minutes, times:[time]} open=false when no weekly hours are set. Leaves out taken, closed and too-soon times.
- POST /api/bookings {starts_at,mode:"online"|"chambers",name,phone,email,place,timezone,lang,matter,other_party,summary} → 201 {reference}. The time must be one GET /api/slots offers now, else 409 slot_taken; a race is caught by the unique index and gives the same. Limits: 5 an hour for each address, 3 open requests for each phone. `timezone` must be a real IANA zone. `matter` is one of: travel, passport, criminal, property, family, highcourt, other.
- GET /api/bookings → {bookings:[{id,reference,starts_at,minutes,status,mode,matter,payment_status}]} own
- GET /api/office/bookings → {bookings:[all columns, plus fee, payment_id, payment_status, conflicts:[{kind:"client"|"lead"|"booking"|"email",name}]]]} conflicts: people whose name matches `other_party`, or whose recorded other_party matches this person's name (case and spacing ignored, whole-name or all words of a name of two words or more). A hint, never a decision.
- POST /api/office/bookings/:id/accept {fee (whole rupees, 0 = free), office_note} → {booking, client, link|null}. In one transaction: finds the client by phone, never by email, or adds them without the unchecked email, joins the booking to them, status "accepted" with a due payment, or "confirmed" when the fee is 0. link only if that client has no password yet. A disabled client gives 409 client_disabled.
- PUT /api/office/bookings/:id {status:"cancelled"|"done", office_note, starts_at} → {booking}. Cancelling cancels an unpaid payment. starts_at moves the booking (any future time that is free).

## Fees (payments.mjs)
- GET /api/payments → {payments:[{id,description,amount,status,note,created_at,paid_at,receipt_id}]} own
- POST /api/payments/:id/receipt {document_id} → {payment}. Own payment that is due or submitted; the document must be own, ready, kind receipt. Status becomes submitted.
- GET /api/office/payments → {payments:[+client_name,client_id,booking_id,case_id]} · POST /api/office/payments {client_id,case_id|null,description,amount} → {payment}
- PUT /api/office/payments/:id {status:"paid"|"due"|"cancelled", note} → {payment}. paid sets paid_at and confirms its accepted booking, in one transaction. due returns a receipt with a note. A paid payment cannot change (409 already_paid).

## Reminders (reminders.mjs, src/remind.mjs, netlify/functions/remind.mjs)
- `remind(db, env, now, send)` makes rows for open cases' next_hearing and confirmed bookings, 7, 1 and 0 days before in Lahore for hearings, 1 and 0 for bookings (0 days = today). Safe to run any number of times. If RESEND_API_KEY and MAIL_FROM are set and the client has an email: sends one email in their language that names no case facts beyond the date and says to sign in. Claims the row before sending so it can never go twice; releases it if sending failed. Runs daily at 03:00 UTC (08:00 Lahore).
- GET /api/reminders → {reminders:[{id,kind,for_date,title}]} own, today or later
- GET /api/office/reminders → {reminders:[{id,kind,for_date,days_before,client_name,phone,lang,title,emailed_at,whatsapp_at}]} for_date today or later · POST /api/office/reminders/:id/whatsapp → marks it sent

## Cases (cases.mjs)
- GET /api/cases → {cases:[{id,title,court,case_no,stage,status,next_hearing,hearing_note}]} own · GET /api/cases/:id → {case,updates:[{id,body,created_at}],documents}
- GET /api/office/cases → {cases:[+client_id,client_name,office_note]} · GET /api/office/cases/:id → {case (+office_note, client_name),updates,documents,payments}
- POST /api/office/cases {client_id,title,court,case_no,stage,next_hearing,hearing_note,office_note} → {case} · PUT /api/office/cases/:id same fields without client_id, plus status → {case}
- POST /api/office/cases/:id/updates {body} → {update} · DELETE /api/office/cases/:id/updates/:update

## Documents (documents.mjs)
- POST /api/documents {name,type,size,kind:"document"|"receipt",case_id|null, client_id (office only)} → 201 {id,parts,part_size}. PDF, JPG, PNG, 1 byte to 15 MB, else file_type / file_size. part_size 3 MB. A case_id must belong to the same client. At most 200 ready files and 20 unfinished for each client (too_many).
- PUT /api/documents/:id/parts/:n (raw application/octet-stream, n from 0) exact expected length; only the uploader, only while not ready
- POST /api/documents/:id/finish → {document}. Checks every part is there, the total size, and that the first bytes match the type; otherwise deletes it and gives file_type
- GET /api/documents → {documents:[{id,name,type,size,kind,case_id,created_at,mine}]} own and ready · GET /api/office/documents?client_id= → the same plus client_name
- GET /api/documents/:id/file → the file. Always `Content-Disposition: attachment` with a safely encoded name, nosniff, `Content-Security-Policy: sandbox`, no-store. Streamed part by part. Logged.
- DELETE /api/documents/:id: office any (removes parts too; 409 in_use when it is the receipt of a paid payment); client only their own unfinished upload

## Leads (leads.mjs), taken over from the Register app
- GET /api/office/leads → {leads:[{id,name,phone,platform,issue,status,dateContacted,followup,nextAction,notes:[{ts,text}]}]} the Register backup format exactly, so an export is {leads} saved as a plain array
- POST /api/office/leads · PUT /api/office/leads/:id · DELETE /api/office/leads/:id · POST /api/office/leads/:id/notes {text}
- POST /api/office/leads/import {leads:[...]} → {added,updated,notes}. All or nothing, up to 5000. Running the same file twice changes nothing. Bad rows give 400 {error:"invalid_lead"} with {row}.
