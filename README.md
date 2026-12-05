# Family Gift

A colorful collaborative gift-planning web app for Netlify Unwrapped Track 1 (gifting).

## Local development

Requires Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open http://localhost:4173. The local server binds only to loopback. It uses SQLite in `.data/family-gift.sqlite`; restarting preserves rooms. This folder is ignored by Git. The demo creates a separate room with fictional members and ideas, editable by the visitor.

```sh
npm test
npm run build
```

## Features

- Organizers create a username and password, then create rooms or reopen them from My rooms. Older organizer links can be linked to an account from the room footer. The account itself does not require an email address, so there is no password reset flow yet.
- Create a gift room with a recipient, occasion, budget, currency, and reveal date. The public demo requires no account and starts with fictional payment statuses.
- Invite people using a separate invitation link. Personal member links restore their identity on another device.
- Add gift ideas with descriptions, prices, category, and optional external links.
- One private, changeable vote per member; the organizer closes voting to inspect totals, then locks the final gift.
- Optional planned contributions, with a group total and an equal-share suggestion. No money is collected.
- Organizers can add or disable bank, PayPal.Me, and crypto destinations. Disabling a destination preserves prior reports. Anyone holding an invitation can join without an account or approval step. Returning members and organizers retain their existing role when reopening an invitation.
- All members see the member list, planned amounts, submitted amounts, and payment status. A bank report requires sending bank, sender account name, and transfer reference. PayPal requires sender name and transaction ID; crypto requires a transaction hash. The organizer alone sees proof details and can mark the exact report they reviewed confirmed or unresolved. Contributions can close or reopen independently of the surprise.
- One editable greeting per member, collected into the shared card.
- Recipient link exposes no gift or messages before the scheduled reveal, unless the organizer explicitly opens early.
- Organizer can erase room contents and revoke every link.
- Responsive desktop/mobile UI, accessible dialogs, focus indicators, reduced-motion support, and original inline SVG illustrations. No external asset requests, trackers, or payments.

## Backend and Netlify

`netlify/server/index.mjs` exports a Node HTTP server. Netlify Server owns account sign-in, authorization, the room API, voting, gift selection, and recipient reveal. The frontend uses URL fragments, so invitation/access tokens do not appear in HTTP request URLs or referrers. Member secrets and organizer session tokens are hashed in storage. Organizer passwords are salted and hashed with scrypt and sessions use an HttpOnly cookie. Keep member access links private.

Local development uses SQLite. Hosting uses `@netlify/database` with a Postgres transaction and row lock for each room mutation. Database is supporting storage; Server remains the featured primitive. The migration lives under `netlify/database/migrations/`. Storage is never an in-memory-only room cache. The app refreshes visible room state every five seconds and pauses updates while hidden or editing.

For a Netlify preview, connect this repository to the intended Netlify credit-based team. Verify Node 24+, Netlify CLI 27.17.0+, database provisioning/migration, and the Server runtime in a preview before production. `npm run build` builds static assets only; the platform bundles the Server separately.

## Verification limits and operational scope

Local tests cover sign-in and sign-out, room ownership, joins, concurrent writes, private voting, contribution closure, payment validation, stale report rejection, disabled destinations, organizer-only review, gift selection, card edits, scheduled reveal, SQLite persistence, and deletion. PayPal, bank and crypto actions are manual records, so confirm with the receiving account. Netlify Server and Postgres still need validation on an authorized preview. Small private groups are limited to 30 members and 40 ideas.

## Submission reminders

English entry; a public free Netlify site through December 31, 2026; screenshot/video explaining the core Netlify Server use; freeze production after the Track 1 deadline until winners are announced. Repository URL is optional, but maintain source history. Review the official rules at https://www.netlify.com/unwrapped/rules/ before submission.
