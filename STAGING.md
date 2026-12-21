# Kudos Cup release and staging checklist

Run each phone flow twice, once in Android Chrome and once in iPhone Safari. Record the OS, browser version, build, network, time in IST and outcome. Use separate test identities, a second phone for calls and QR scans, and a desktop for the organiser panel. Keep screenshots free of PINs and real student details.

## Before deploying

- [ ] Use an isolated database and HTTPS staging origin. Set `NEXT_PUBLIC_SITE_URL` to that origin before building so transactional links and QR codes stay on staging. Search canonicals intentionally point to https://kudoscup.com. Use synthetic students, a test mailbox and a test UPI payee. Cancel before authorising any real debit. Simulate settlement with the bank rows below.
- [ ] Back up the database. For an existing 1ee2c22 database, use the normal deploy script's Drizzle push **or** run `scripts/attempt-progress.sql` once before starting Milestone 1. Skip the SQL if the columns already exist. For a fresh test database run `npm run db:push`. Check `PRAGMA table_info(attempts)` for `answer_seq` and `flash_played`, defaulting to zero and an empty JSON array. Keep the font dependencies installed on the server.
- [ ] Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. Milestone 4 also supports `npm run build -- --webpack`. Start the production build with `npm start -- --hostname 127.0.0.1` and run `npm run test:public` in another terminal. Expect 27 URLs and 17 social images.
- [ ] Prepare student and school accounts with unpaid, submitted and verified payments, an in-window slot, a missed slot, a final slot with one seat left, and a second slot with 100 bookings. For boundary tests use an isolated test clock on server and devices or run at the stated times. Rebuild or clear staging page caches between simulated dates. Changing the phone clock alone cannot exercise server deadlines.

## On each phone

1. **Arrival and practice.** Open `/` on mobile data with a fresh tab, then on Wi-Fi. Rotate to landscape and back. Confirm Exam login stays visible outside the menu. Pick Class 3 in the challenge, try a wrong and correct option, then open the free test. Expect `/practice/class-3-abacus-mock-test`, ages 7–10 and 45 questions in 10 minutes for the full mock. Reveal a sample answer. Finish a quick mock with one section left blank. Check accuracy, speed, suggested topic and the WhatsApp draft with the class URL. Cancel the draft. Tap Register and check `/register?class=class-3`, an editable selection and the next open slot. Repeat the direct registration link with Nursery and Class 12.
2. **Registration and accessibility.** Turn on TalkBack on Android or VoiceOver on iPhone. Submit an empty form and hear the first field and error. In Class 12 check 2 and 31 December 2007 are accepted and 1 December 2007 is rejected. Check the privacy disclosure and correction link. Preview the mixed name `श्रेया ਕੌਰ தமிழ் শ্রী Singh`. Open the sample PDF and confirm the SAMPLE watermark and no real student details.
3. **Prices and UPI switching.** At 23:59 on 25 December 2026, midnight and 00:59 on 26 December expect ₹10 for a student and ₹999 for a school. Leave a tab open across 01:00 IST. New quotes must become ₹499 and ₹9,999. A stale submitted quote must prompt a refresh. Reopen a pre-cutoff registration and verify the original fee in the QR, payment app, dashboard, receipt and email. On Android use the app chooser. On iPhone use the open-app prompt or scan the QR with the second phone if no app handles the link. Check payee and amount, cancel and return to the same tab. Confirm the login and registration number survived. Submit a synthetic UTR. Expect **Reference received**, booking first and the QR collapsed under **Update payment**. Repeat for a school.
4. **Availability and booking.** At `/schedule` check the heading and open, full and closed date labels. Pick a time in the booking form, switch dates and verify it clears. Select the last free seat, background the browser and fill the seat from another account. Return and confirm the selection clears and submission cannot overbook. At 19:49 on 31 December 2026 check the final available slot. At 19:50 IST try registration, opening payment, submitting a previously opened UTR form and booking. All must stop. Repeat with every slot full before cutoff. Verify already-paid help offers email with the code and UTR. Payment never reserves a seat.
5. **Login and recovery.** Visit `/login`. Exercise forgotten PIN, pending payment and missed slot rebooking. Confirm a valid reset email, one successful reset, rejection on reuse and expiry after 30 minutes. Run **Check device and network** on the dashboard online, then in airplane mode. Reconnect and repeat before starting the live test.
6. **Answer persistence.** In a timed staging attempt select an answer and reload within two seconds, accepting the browser warning if shown. The answer must survive and sync before the deadline. On a throttled connection check **On this device**, **Saving…** and finally **Saved** only after acknowledgement. Switch to airplane mode, choose another answer and wait over eight seconds. There must be no false acknowledgement. Reconnect before time runs out and check the saved answer after reload. In another attempt reconnect after the deadline and confirm the timer cannot restart.
7. **Calls, interruptions and submit.** During a Flash countdown try Next, Previous, the palette and Submit. All must stay locked. Answer an incoming phone call so the browser backgrounds before number one. Return and restart. Repeat after the first number appears. Playback must be used even after reload. A call banner that leaves the tab visible is not a visibility exit. On a fresh attempt background and return three times, disconnect immediately on the third exit, then reconnect. Confirm three exits and a flag in `/admin/attempts`. With a Bluetooth keyboard focus Submit and press Enter. Tab and Shift+Tab stay in the dialog, Escape closes it and restores focus. Let a separate attempt time out while reloading. Expect one submission record and one confirmation.
8. **School import.** Paste the following three lines in the school dashboard. Preview before importing. Row 1 must warn about discarded contacts, row 2 must fail calendar validation and row 3 must be valid. Download the invalid CSV, correct the date and preview again. Import only once. Check the awaiting-booking count increases by the imported total, then decreases after a booking and refresh. Check login slips.

```csv
Anya Test,14/05/2017,3,bad,bad
Dev Test,31/02/2020,1
Noor Test,20/05/2017,3
```

## Organiser checks with both devices

- [ ] In `/admin/payments` prepare pending student UTR `500000000000` at ₹499 and school UTR `600000000000` at ₹9,999. Preview the two rows below. Both must appear under exceptions and remain pending. Repeat with a debit, a duplicate row, a reference already verified and an unknown reference. Then change the two amounts to `499.00` and `9999.00`. Preview must make no writes. Verify clean matches, repeat the import and confirm zero additional approvals. Use at most 300 headerless rows, comma or tab separated, with no currency symbols or digit grouping.

```csv
500000000000,CR,1
600000000000,CREDIT,1.00
```

- [ ] Publish test results for a class with two equal nonzero scores and equal durations, submitted one minute apart. Leave the earlier entry pending, then approve it. Expect the earlier entry at rank 1, the other at rank 2, one Champion and a new `admin:payment-rerank:*` entry in settings. Download both PDFs again. Check names and vowel signs at high zoom, scan the QR on the other phone, and compare rank and award at `/verify`. Check that the Hall of Fame shows only the intended public details.
- [ ] Send a test from `/admin/emails` to a controlled mailbox. Match timestamps and recipients against the inbox, spam folder and delivery log for registration, PIN reset, payment verification or rejection, booking and submission. Trigger result emails on staging and repeat once to verify deduplication. Open links on both phones. Confirm they stay on staging and no email exposes a PIN.

## Search and performance

- [ ] Run the [Rich Results Test](https://search.google.com/test/rich-results) on the public staging HTML for `/`, `/rules`, `/schools`, `/practice/class-3-abacus-mock-test` and `/results`. Use code input for protected staging. Check the [Schema Markup Validator](https://validator.schema.org/) for types the Google tool does not report. Compare event dates, India eligibility, availability and fees against the page. Check founders, FAQ answers, sample questions and breadcrumbs. Record errors separately from rich-result eligibility.
- [ ] Check `/robots.txt`, `/sitemap.xml`, `/llms.txt`, the 15 class links and the default, class and results social cards. Check private pages for noindex. Keep staging out of the search index.
- [ ] Record at least three cold and three warm loads of `/` per network. Use Chrome remote inspection on Android and Safari Web Inspector on iPhone. Check font loading, shifts around the hero and pricing, horizontal overflow, and the slot refresh. Record layout shifts with a performance trace where available and target CLS 0. Repeat a mobile Lighthouse run. Use the following command to separate DNS, TCP, TLS and server wait. Timings are cumulative in seconds. Repeat with the staging host.

```sh
curl -sS --compressed -D - -w 'DNS %{time_namelookup} TCP %{time_connect} TLS %{time_appconnect} TTFB %{time_starttransfer}\n' \
  -o /dev/null https://kudoscup.com/ -o /dev/null https://kudoscup.com/ -o /dev/null https://kudoscup.com/
```

On 21 December 2026 the existing live homepage returned prerendered HTML through Caddy with a 60-second cache. One cold connection took 1.686 s to first byte, including 1.067 s DNS and 1.434 s through TLS. Two reused connections took 0.213 s and 0.186 s. The first response was STALE and both repeats were HIT. This single location cannot establish field performance. If cold requests remain slow, compare resolver and network timings across locations before changing origin rendering or DNS hosting. The new build revalidates public snapshots after 300 seconds, keeps transaction checks live and preloads two local variable fonts.
