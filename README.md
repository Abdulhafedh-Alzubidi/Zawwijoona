# مراسيم | Maraseem

A wedding-planning PWA (Arabic/English, RTL) rooted in Hadhrami traditions, with two modes:

- **Individual weddings** — dashboard, planning timeline (contract, henna, magyal, banquet), services, guests, teams and budget.
- **Mass weddings** — couples, field committees with QR portals and a broadcast hub, rations/logistics calculator, budget and sponsors, and schedule.

It also includes a Gemini-powered assistant that knows Hadhrami wedding traditions.

## Stack

- React 19 + Vite, Tailwind CSS, `vite-plugin-pwa` (installable, auto-updating)
- Firebase Auth + Firestore
- Vercel hosting, with `/api/gemini` as a serverless proxy for the AI assistant
- SheetJS (`xlsx`) for Excel import in mass-wedding mode, `qrcode` for committee portals

## Getting started

```bash
npm ci
npm run dev     # local dev server
npm test        # Vitest suite
npm run build   # production build
```

## Environment variables

Set these in `.env.local` for development and in Vercel for production:

| Variable | Used by |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase client config; also used by `/api/gemini` to verify ID tokens |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase client config |
| `VITE_FIREBASE_PROJECT_ID` | Firebase client config |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase client config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase client config |
| `VITE_FIREBASE_APP_ID` | Firebase client config |
| `GEMINI_API_KEY` | Server only — `/api/gemini` proxy. Never expose it to the client. |

`FIREBASE_API_KEY` can be set instead of `VITE_FIREBASE_API_KEY` for the server-side token check if you prefer a separate variable.

## Firestore rules

`firestore.rules` scopes every document to its owner (`users/{uid}` and subcollections), and lets committee QR portals read a single `public_committees/{id}` document without an account (listing is denied, writes are owner-only).

Rules do **not** deploy with the app. After changing them, publish explicitly:

```bash
firebase deploy --only firestore:rules
```

or paste `firestore.rules` into Firebase Console → Firestore Database → Rules → Publish.
