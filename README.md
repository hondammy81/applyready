# ApplyReady

**Private-first job-application prep.** Your resume is the most sensitive
text you own — your work history, your gaps, your story. Most AI prep tools
ask you to paste it into a cloud form. ApplyReady is built the other way
around: **personal text is processed on your device; only public text goes
to the cloud.**

Built for the [#BuildHybridAI](https://firebasehybridaihackathon.devpost.com/)
hackathon. Licensed under [Apache-2.0](LICENSE).

## How the hybrid split works

ApplyReady routes every AI call by *what the text is*, using
[Firebase AI Logic](https://firebase.google.com/docs/ai-logic) hybrid
inference — and shows you the routing on every single result:

| Step | What it does | Runs on | InferenceMode |
|---|---|---|---|
| 1. Tailor my bullets | Rewrites your resume bullets against the job post | **On-device** (Gemini Nano) | `ONLY_ON_DEVICE` |
| 2. Match score | Extracts job requirements; returns structured JSON (met / partial / missing + evidence) and a 0–100 score | **Cloud** (Gemini) | `PREFER_IN_CLOUD` |
| 3. Interview prep | 5 likely questions with STAR outlines, built from your match gaps | **Cloud** (Gemini) | `PREFER_IN_CLOUD` |
| 4. Cover-letter draft | Short draft built only from your bullets | **On-device** (Gemini Nano) | `ONLY_ON_DEVICE` |

Every result carries a badge showing the `inferenceSource` Firebase AI
Logic actually reported (`ON_DEVICE` / `IN_CLOUD`) — the hybrid behaviour
is visible in the product, not just described here.

Privacy rules the app enforces:

- Resume text is **never** sent to the cloud silently. If the on-device
  model is unavailable, the private steps stop and ask — the only way they
  use the cloud is an explicit opt-in toggle on step 1; step 4 never uses
  the cloud.
- No account, no backend, no database. Your inputs live in your browser's
  localStorage only.
- All inference goes through Firebase AI Logic (Gemini Developer API
  backend for cloud calls). No other model API is called anywhere.

## Tech

- Vite + vanilla JS, `firebase` JS SDK (v13) — `firebase/ai`:
  `getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode`,
  `initializeDeviceModel()` (called after a user gesture, before the first
  on-device prompt), structured output via `Schema` for the match score.
- On-device path needs Chrome desktop v139+ with Gemini Nano (Prompt API
  flag `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`).
  On other browsers the app says so and the private steps wait for your
  opt-in rather than uploading anything.
- App Check is wired in `src/firebase-backend.js` (debug token supported
  for localhost, as the contest rules allow).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm run test:mock  # end-to-end smoke test of the 4-step flow (demo mode)
```

### Demo mode vs live mode

Out of the box the app runs in **demo mode**: `src/firebase-config.js`
ships with `firebaseConfig = null`, so all four steps are answered by a
local mock backend (`src/mock-backend.js`) behind the *same interface* as
the real backend, with badges showing the routing the live app will use.
Demo results are labelled "DEMO DATA" on screen — nothing is faked to look
like a real model.

To go live, paste your Firebase web config into that **one file**
(`src/firebase-config.js`) — the app detects it and routes everything
through Firebase AI Logic (`src/firebase-backend.js`). No other file
changes.

## Layout

```
src/
  firebase-config.js   the one file to change for live mode
  firebase-backend.js  real Firebase AI Logic integration
  mock-backend.js      demo-mode backend, same interface
  ai-client.js         step API + the hybrid routing table
  main.js              UI wiring, badges, localStorage
  style.css
scripts/smoke-test.mjs end-to-end flow test (demo mode)
```
