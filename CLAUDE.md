# Trips app (Evan and Mickey)

A static, offline web app on GitHub Pages: https://evan7979.github.io/Trips/

The repository is public, so all trip data is locked:
- `data.enc.json` holds the trip data, sealed with the public key in `tools/pub.jwk.json` (RSA-OAEP wrapping an AES-GCM key).
- `keybox.json` holds the private key, locked with the shared passcode (PBKDF2). The passcode is never stored anywhere in this repo or in Claude's memory: only Evan and Mickey know it.
- Never commit unlocked data (`data.json`), bank exports or anything listed in `.gitignore`.

## Updating the trip data
1. Read the "ER & MD Travel" Google Sheet (Items, Trip budgets and App edits tabs), the trip events in Google Calendar ("Trip:" in the description) and the money plan's card transactions.
2. Put them in `tools/` as `items.json`, `calendar.json` (trip events), `events.json` (every calendar event during the trips), `legs.json`, `tx.json`, `sheet.json`, `edits.json` (the App edits tab's rows), `packing.json` (the Packing tab's rows, A:C) (these are gitignored), with `core.js` taken from the money app ("ER & MD Money Plan" artifact) so the budget rules match.
3. `node tools/gen.js` (run inside `tools/`) writes `data.json`; then `node seal.js data.json ../data.enc.json`.
4. Commit only `data.enc.json` and push. Phones pick it up next time they're online.

Bump `VERSION` in `sw.js` whenever `index.html` changes so phones fetch the new app.

## Editing and deleting from the app
- Edits and deletions made in the app are shared by both phones through the travel sheet's "App edits" tab (Key, Trip, Edit as JSON, Updated), written by the `doPost` in Evan's live-refresh Apps Script. They never change Google Calendar or the Items tab.
- A plan's key is `type|title in lower case|start` from the original data. If the plan changes in Google itself, the key no longer matches and Google's version shows.
- Deleting a booking only hides it from the itinerary; its cost still counts in the budget.
- Without live refresh set up on a phone, that phone's edits wait on the phone.

## Documents (boarding passes, e-tickets, vouchers)
- Lock a file with `node adddoc.js <file>` inside `tools/`: it writes `docs/<id>.enc.json` and prints the id. Never commit the original file.
- Record it in the travel sheet's Items row, column N ("Docs saved"), as `id|Name|mime`; several are separated by `; `. A document not tied to a booking gets its own Items row.
- Name boarding passes "Boarding pass …" so the app ticks them off. The app keeps every document on the phone for offline use.
- Evan and Mickey forward documents to Evan's Gmail with "Trips" in the subject.

## Ubers
- Airport Ubers are automatic: for every flight (not connections) the app shows "Book by" so they're at the airport 2 hours before departure.
- When Evan asks for an Uber somewhere, add an Items row: type `uber`, title "Uber to <place>", D = the time to be there (local, as text), E = its time zone, I = the destination address, trip in A. The app then shows the "Book by" card from 8 hours before. Also add a calendar event "Uber - <place>" at the booking time (15 min, Mickey invited, popup at the time).
- Drive times: live from Google's Routes API when `MAPS_KEY` is set in index.html (a browser key restricted to evan7979.github.io, Routes API only); otherwise a typical figure each phone can adjust.

## Instant spends (card alerts and cash)
- `tools/spends.gs` is a separate Apps Script web app ("Trips spends") on Evan's account. Its GET returns Capital One purchase alert emails from Gmail (`card`) and the travel sheet's "Spends" tab (`cash`); its POST adds or deletes cash rows. Its address and key are set per phone in Trips › Settings: instant spends.
- The app counts a card alert until a bank-feed line for the same purchase appears (same amount, or up to 35% more with the same merchant for tips, posted within a week), then the feed line takes over. Bookings and home bills are left out by the `NOT_DAYS` list.
- Cash in pounds or euros is turned into dollars on the phone at that day's rate and saved with both amounts.
