// ============================================================================
// firebase-config.js — THE ONE FILE TO CHANGE FOR LIVE MODE
// ----------------------------------------------------------------------------
// Today this file ships with `firebaseConfig = null`, which puts ApplyReady
// in DEMO MODE: every AI call is answered by the local mock backend in
// src/mock-backend.js, behind the exact same interface the real Firebase
// backend uses. No credentials, project IDs, or API keys are fabricated —
// there is simply no Firebase project yet.
//
// After Dammy creates the Firebase project (see TAPS-FOR-DAMMY.md in the
// parent folder), paste the web config object from the Firebase console
// (Project settings → Your apps → Web app) below, replacing `null`:
//
//   export const firebaseConfig = {
//     apiKey: "...",
//     authDomain: "...",
//     projectId: "...",
//     appId: "...",
//   };
//
// That single change flips the app to LIVE MODE: src/ai-client.js detects a
// real config and routes all inference through Firebase AI Logic
// (src/firebase-backend.js). Nothing else in the codebase changes.
//
// NOTE: a Firebase web config is not a secret key — it identifies the
// project. Access is governed by Firebase App Check + console rules, which
// the guided AI Logic setup enables. Still, this file is the only place the
// config lives, so it can be rotated in one spot.
// ============================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyDt6f1Ww1DJJ0SrJ_dij7fbsKZzgouC238",
  authDomain: "applyready-5bd69.firebaseapp.com",
  projectId: "applyready-5bd69",
  storageBucket: "applyready-5bd69.firebasestorage.app",
  messagingSenderId: "515161306859",
  appId: "1:515161306859:web:d0383b9ad72f1eb098f0ae"
};

// App Check debug token for localhost development. The hackathon rules
// accept debug tokens in submissions. Leave null until the Firebase project
// exists; src/firebase-backend.js only uses it when a config is present.
// To use one: register the debug token printed in the browser console on
// first live run (Firebase console → App Check → Apps → Manage debug
// tokens), then paste it here.
export const appCheckDebugToken = null;
