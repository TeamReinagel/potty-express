# Potty Express

A train-themed potty training tracker for phones. Every potty trip adds a car to the day's train.

- **Today**: one-tap logging, a potty timer shown as a departure board, undo and trip details
- **Rewards**: tickets, an editable reward route, badges
- **Mystery cargo**: every trip earns a crate to tap open, a collection to fill, and now and then a real-life treat
- **Daily places**: the scenery changes each day and stays a secret until the first trip
- **Train wash**: a mud-tapping game for the child to play while being wiped
- **Ride**: a six-step picture guide for the child, with a 20-second hand washing countdown
- **Progress**: daily chart, accidents by time of day, usual gap between pees, full logbook
- **Follow link**: a view-only page for family and friends, who can send encouragement back
- **More**: several children, caregiver sharing, readiness checklist, parent guide, CSV export, backup

## How it works

Static files in `public/`, no build step. Data lives in the browser's local storage.
Caregiver sharing is optional: `netlify/functions/sync.mts` keeps each phone's copy in Netlify Blobs, filed under a
hash of a random 20-character family code. Anyone with the code can read and edit that log.

Potty time notifications use standard web push. Phones post the next due time to `/api/remind`, and
`netlify/functions/remind.mts` runs every minute to send what is due. The signing keys are generated on the server the
first time they are needed and live only in Netlify Blobs.

The follow link is separate from caregiver sharing. A family phone publishes a small summary (see `snapshot()` in
`core.js`) under its own random code; the link can read that summary and send a cheer, and nothing else
(`netlify/lib/follow.mts`). Cheers wait on the server until a family phone collects them.

`core.js` is the data logic, `play.js` the surprises and scenery, `art.js` the drawings, `app.js` the interface.

## Develop

    npm install
    npm test
    npx netlify dev
