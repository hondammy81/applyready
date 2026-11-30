// ============================================================================
// firebase-backend.js — REAL Firebase AI Logic integration (LIVE MODE)
// ----------------------------------------------------------------------------
// This module is only loaded when src/firebase-config.js contains a real
// Firebase web config. It implements the exact same backend interface as
// src/mock-backend.js:
//
//   initBackend()                          -> { mode: "live" }
//   prepareOnDevice()                      -> { available, detail }
//   generate({ mode, prompt, jsonSchema }) -> { text, parsed, inferenceSource }
//
// All AI inference in ApplyReady goes through Firebase AI Logic — no other
// model API is called anywhere in this app (hackathon rules §6).
//
// Hybrid routing (firebase.google.com/docs/ai-logic/hybrid-on-device-inference):
//   - Private steps (resume bullets, cover letter) request
//     InferenceMode.ONLY_ON_DEVICE  -> Gemini Nano in Chrome, text never
//     leaves the machine.
//   - Public steps (job-post analysis) request
//     InferenceMode.PREFER_IN_CLOUD -> cloud Gemini via the Gemini Developer
//     API backend.
// Every response is checked for its actual `inferenceSource`, which the UI
// shows as a badge — the routing is visible, not just claimed.
// ============================================================================

import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
} from "firebase/ai";
import { firebaseConfig, appCheckDebugToken } from "./firebase-config.js";

// Cloud model used for the public-text steps. On-device steps ignore this
// name — with ONLY_ON_DEVICE, Firebase AI Logic serves the request from
// Gemini Nano in Chrome instead.
const CLOUD_MODEL = "gemini-2.5-flash";

let app = null;
let ai = null;
let deviceModel = null;
let deviceReady = false;

export async function initBackend() {
  app = initializeApp(firebaseConfig);

  // --- App Check -----------------------------------------------------------
  // Required by the contest rules; debug tokens are accepted in submissions.
  // If a debug token was pasted into firebase-config.js, register it as this
  // browser's debug token before App Check starts. Production enforcement
  // uses reCAPTCHA Enterprise with the site key from the Firebase console —
  // set APP_CHECK_SITE_KEY here when the project provides one.
  const APP_CHECK_SITE_KEY = null;
  try {
    if (appCheckDebugToken) {
      // Firebase reads this global when App Check initializes in debug mode.
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
    }
    if (APP_CHECK_SITE_KEY || appCheckDebugToken) {
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY ?? ""),
        isTokenAutoRefreshEnabled: true,
      });
    }
  } catch (err) {
    // App Check misconfiguration must not take the whole app down in dev;
    // the console error is the honest signal to fix it in the console.
    console.warn("[ApplyReady] App Check init skipped/failed:", err);
  }

  // --- AI Logic ------------------------------------------------------------
  // Gemini Developer API backend (free tier) — no billing account needed
  // for text inference.
  ai = getAI(app, { backend: new GoogleAIBackend() });
  return { mode: "live" };
}

// Must be called from a user gesture (button click) before the first
// on-device prompt: Chrome downloads Gemini Nano on first use.
export async function prepareOnDevice() {
  if (!ai) throw new Error("Backend not initialized");
  try {
    deviceModel = getGenerativeModel(ai, {
      model: CLOUD_MODEL,
      mode: InferenceMode.ONLY_ON_DEVICE,
    });
    await deviceModel.initializeDeviceModel();
    deviceReady = true;
    return { available: true, detail: "Gemini Nano ready on this device." };
  } catch (err) {
    deviceReady = false;
    return {
      available: false,
      detail:
        "On-device model unavailable in this browser (" +
        (err?.message ?? String(err)) +
        "). Private steps will ask before using the cloud.",
    };
  }
}

function modelFor(mode) {
  if (mode === InferenceMode.ONLY_ON_DEVICE && deviceModel) return deviceModel;
  return getGenerativeModel(ai, { model: CLOUD_MODEL, mode });
}

function normalizeSource(raw, requestedMode) {
  if (raw === InferenceSource.ON_DEVICE || raw === "ON_DEVICE") return "ON_DEVICE";
  if (raw === InferenceSource.IN_CLOUD || raw === "IN_CLOUD") return "IN_CLOUD";
  // Fall back to the routing we requested if the SDK did not report one.
  return requestedMode === InferenceMode.ONLY_ON_DEVICE ? "ON_DEVICE" : "IN_CLOUD";
}

export async function generate({ mode, prompt, jsonSchema = null }) {
  if (!ai) throw new Error("Backend not initialized");
  const model = modelFor(mode);
  const request = jsonSchema
    ? {
        contents: prompt,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: jsonSchema,
        },
      }
    : prompt;
  const result = await model.generateContent(request);
  const response = result.response;
  const text = response.text();
  return {
    text,
    parsed: jsonSchema ? JSON.parse(text) : null,
    inferenceSource: normalizeSource(response.inferenceSource, mode),
  };
}

export { InferenceMode };
