// ============================================================================
// mock-backend.js — DEMO MODE backend (no Firebase project yet)
// ----------------------------------------------------------------------------
// Implements the SAME interface as src/firebase-backend.js:
//
//   initBackend()                          -> { mode: "demo" }
//   prepareOnDevice()                      -> { available, detail }
//   generate({ mode, prompt, jsonSchema, mock }) -> { text, parsed,
//                                                     inferenceSource }
//
// `mock` carries the structured step inputs (bullets, job text, match
// result). The live backend ignores it and uses `prompt`; the demo backend
// uses it to produce deterministic, input-derived demo output with plain
// local logic (keyword matching + templating). Nothing here pretends to be
// a real model: the UI labels every demo result as demo data, and the
// reported inferenceSource mirrors the routing the live app would request
// (ONLY_ON_DEVICE -> ON_DEVICE, PREFER_IN_CLOUD -> IN_CLOUD) so the badge
// UI can be exercised end-to-end before the Firebase project exists.
// ============================================================================

import { InferenceMode } from "firebase/ai";

// A small, explicit skill vocabulary for the demo match logic. The live
// cloud model extracts requirements from the job post itself; the demo
// approximates that by scanning the post for these known terms.
const SKILL_TERMS = [
  "javascript", "typescript", "python", "java", "sql", "react", "node",
  "aws", "azure", "gcp", "firebase", "docker", "kubernetes", "git",
  "linux", "networking", "security", "ci/cd", "agile", "testing",
  "rest api", "graphql", "mongodb", "postgresql", "machine learning",
  "data analysis", "project management", "communication", "leadership",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function initBackend() {
  return { mode: "demo" };
}

export async function prepareOnDevice() {
  // Demo mode cannot prove a real on-device model; it reports the simulated
  // path as available so the full flow can be exercised, and the UI marks
  // the whole session as DEMO MODE so this is never mistaken for proof.
  return {
    available: true,
    detail: "Demo mode: on-device path simulated locally (no model downloaded).",
  };
}

function findTerms(text) {
  const lower = (text ?? "").toLowerCase();
  return SKILL_TERMS.filter((t) => lower.includes(t));
}

function mockMatchScore({ jobText, bulletsText }) {
  const required = findTerms(jobText);
  const have = new Set(findTerms(bulletsText));
  const requirements = required.map((term) => {
    const met = have.has(term);
    return {
      requirement: term,
      status: met ? "met" : "missing",
      evidence: met
        ? `Mentioned in your bullets: "${term}"`
        : "Not found in your current bullets",
    };
  });
  const metCount = requirements.filter((r) => r.status === "met").length;
  const score = requirements.length
    ? Math.round((metCount / requirements.length) * 100)
    : 0;
  return {
    score,
    summary: requirements.length
      ? `Demo match: ${metCount} of ${requirements.length} detected requirements appear in your bullets.`
      : "Demo match: no known requirement terms detected in this job post.",
    requirements,
  };
}

function mockTailor({ bullets, jobText }) {
  const terms = findTerms(jobText).slice(0, 3);
  const focus = terms.length ? terms.join(", ") : "the role's core duties";
  const lines = (bullets ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const clean = l.replace(/^[-•*]\s*/, "");
      return `• ${clean.charAt(0).toUpperCase() + clean.slice(1)} — framed for ${focus}.`;
    });
  return lines.length
    ? lines.join("\n")
    : "• (demo) Add at least one resume bullet to tailor.";
}

function mockInterview({ match }) {
  const gaps = (match?.requirements ?? [])
    .filter((r) => r.status !== "met")
    .map((r) => r.requirement);
  const topics = [...gaps, "teamwork", "problem solving"].slice(0, 5);
  while (topics.length < 5) topics.push("your proudest project");
  return topics
    .map(
      (t, i) =>
        `${i + 1}. Tell me about a time you used ${t} to solve a hard problem.\n` +
        `   STAR — Situation: set the scene in one line. Task: your specific responsibility. ` +
        `Action: what you personally did with ${t}. Result: the measurable outcome.`
    )
    .join("\n\n");
}

function mockCoverLetter({ bullets, jobTitle }) {
  const first = (bullets ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)[0] ?? "my recent project work";
  const role = jobTitle?.trim() || "this role";
  return (
    `Dear Hiring Team,\n\n` +
    `I am applying for ${role}. My background includes ${first.replace(/^[-•*]\s*/, "").replace(/\.$/, "")}, ` +
    `and I would welcome the chance to bring that experience to your team.\n\n` +
    `Thank you for your consideration.\n\nSincerely,\n[Your name]`
  );
}

export async function generate({ mode, jsonSchema = null, mock = {} }) {
  await sleep(350); // make the async flow (and badge swap) visible in demo
  const inferenceSource =
    mode === InferenceMode.ONLY_ON_DEVICE ? "ON_DEVICE" : "IN_CLOUD";
  switch (mock.step) {
    case "match": {
      const parsed = mockMatchScore(mock);
      return { text: JSON.stringify(parsed, null, 2), parsed, inferenceSource };
    }
    case "tailor":
      return { text: mockTailor(mock), parsed: null, inferenceSource };
    case "interview":
      return { text: mockInterview(mock), parsed: null, inferenceSource };
    case "cover":
      return { text: mockCoverLetter(mock), parsed: null, inferenceSource };
    default:
      return {
        text: "(demo) No step specified.",
        parsed: jsonSchema ? {} : null,
        inferenceSource,
      };
  }
}

export { InferenceMode };
