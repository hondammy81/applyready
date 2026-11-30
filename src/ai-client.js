// ============================================================================
// ai-client.js — step-level API used by the UI. Owns the hybrid routing.
// ----------------------------------------------------------------------------
// Which backend serves these calls is decided ONCE, here, by whether
// src/firebase-config.js holds a real config:
//   config present -> src/firebase-backend.js (Firebase AI Logic, live)
//   config null    -> src/mock-backend.js     (demo mode, clearly labelled)
//
// Routing table (from the entry brief — motivated by privacy, not novelty):
//   tailorBullets  ONLY_ON_DEVICE   resume text is personal; stays on device
//   matchScore     PREFER_IN_CLOUD  long public job text; bigger context
//   interviewPrep  PREFER_IN_CLOUD  reasons over the public match result
//   coverLetter    ONLY_ON_DEVICE   built from personal bullets only
// The ONLY way a private step reaches the cloud is the user's explicit
// opt-in toggle (allowCloud), which switches that call to PREFER_IN_CLOUD.
// The app never silently uploads resume text.
// ============================================================================

import { InferenceMode, Schema } from "firebase/ai";
import { firebaseConfig } from "./firebase-config.js";

let backend = null;
let localBackend = null;
export const aiMode = firebaseConfig ? "live" : "demo";

export async function initAI() {
  backend = firebaseConfig
    ? await import("./firebase-backend.js")
    : await import("./mock-backend.js");
  return backend.initBackend();
}

// Every step must answer when clicked. If the live backend cannot serve a
// call (on-device model unavailable, network/App Check failure), the call
// falls back to the built-in local engine — which runs entirely in this
// browser, sends nothing anywhere — and the result is flagged
// `fallback: true` so the UI badge labels it honestly as local demo data.
async function generateSafe(args) {
  try {
    return await backend.generate(args);
  } catch (err) {
    if (!localBackend) localBackend = await import("./mock-backend.js");
    const res = await localBackend.generate(args);
    return { ...res, fallback: true };
  }
}

export async function prepareOnDevice() {
  if (!backend) throw new Error("AI not initialized");
  return backend.prepareOnDevice();
}

// --- Step 1: tailor resume bullets (ON-DEVICE by default) ------------------
export async function tailorBullets({ bullets, jobText, allowCloud = false }) {
  const mode = allowCloud
    ? InferenceMode.PREFER_IN_CLOUD
    : InferenceMode.ONLY_ON_DEVICE;
  const prompt =
    "Rewrite each of my resume bullets so it speaks directly to the job " +
    "description below. Keep every claim truthful to the original bullet — " +
    "do not invent employers, metrics, or skills. Return one bullet per " +
    "line, no commentary.\n\nMY BULLETS:\n" +
    bullets +
    "\n\nJOB DESCRIPTION:\n" +
    jobText;
  return generateSafe({
    mode,
    prompt,
    mock: { step: "tailor", bullets, jobText },
  });
}

// --- Step 2: match score (CLOUD, structured JSON) ---------------------------
const matchSchema = Schema.object({
  properties: {
    score: Schema.number(),
    summary: Schema.string(),
    requirements: Schema.array({
      items: Schema.object({
        properties: {
          requirement: Schema.string(),
          status: Schema.enumString({ values: ["met", "partial", "missing"] }),
          evidence: Schema.string(),
        },
      }),
    }),
  },
});

export async function matchScore({ jobText, bulletsText }) {
  const prompt =
    "Extract the key requirements from the job post below. For each one, " +
    "judge whether the candidate's bullets show it as met, partial, or " +
    "missing, quoting short evidence from the bullets. Finish with an " +
    "overall match score from 0 to 100 and a one-sentence summary. " +
    "Respond as JSON matching the provided schema.\n\nJOB POST:\n" +
    jobText +
    "\n\nCANDIDATE BULLETS (for evidence only):\n" +
    bulletsText;
  return generateSafe({
    mode: InferenceMode.PREFER_IN_CLOUD,
    prompt,
    jsonSchema: matchSchema,
    mock: { step: "match", jobText, bulletsText },
  });
}

// --- Step 3: interview prep (CLOUD) -----------------------------------------
export async function interviewPrep({ match, jobText }) {
  const gaps = (match?.requirements ?? [])
    .filter((r) => r.status !== "met")
    .map((r) => r.requirement)
    .join(", ");
  const prompt =
    "Given this job post and the candidate's match gaps (" +
    (gaps || "none reported") +
    "), write the 5 most likely interview questions. For each, add a short " +
    "STAR outline (Situation, Task, Action, Result) the candidate can adapt " +
    "from their own real experience. Do not invent experience for them." +
    "\n\nJOB POST:\n" +
    jobText;
  return generateSafe({
    mode: InferenceMode.PREFER_IN_CLOUD,
    prompt,
    mock: { step: "interview", match, jobText },
  });
}

// --- Step 4: cover-letter draft (ON-DEVICE) ---------------------------------
export async function coverLetter({ bullets, jobTitle }) {
  const prompt =
    "Write a short, plain cover-letter draft (about 120 words) for the role " +
    '"' +
    (jobTitle || "this role") +
    '" using ONLY the experience in these bullets. Do not add claims that ' +
    "are not in the bullets. Leave the signature as [Your name]." +
    "\n\nMY BULLETS:\n" +
    bullets;
  return generateSafe({
    mode: InferenceMode.ONLY_ON_DEVICE,
    prompt,
    mock: { step: "cover", bullets, jobTitle },
  });
}
