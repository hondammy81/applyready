import {
  initAI,
  prepareOnDevice,
  tailorBullets,
  matchScore,
  interviewPrep,
  coverLetter,
  aiMode,
} from "./ai-client.js";

const $ = (id) => document.getElementById(id);
const fields = { title: $("job-title"), job: $("job-text"), bullets: $("bullets") };

// ---- persistence (browser only; nothing leaves the machine) ---------------
for (const [key, el] of Object.entries(fields)) {
  el.value = localStorage.getItem("applyready:" + key) ?? "";
  el.addEventListener("input", () =>
    localStorage.setItem("applyready:" + key, el.value)
  );
}

let lastMatch = null;
let deviceAvailable = false;

// ---- badge -----------------------------------------------------------------
function setBadge(stepEl, inferenceSource, fallback = false) {
  const badge = stepEl.querySelector(".badge");
  if (fallback) {
    badge.textContent = "⚪ Local engine · demo data";
    badge.className = "badge local";
    return;
  }
  const onDevice = inferenceSource === "ON_DEVICE";
  badge.textContent =
    (onDevice ? "🟢 On-device · Gemini Nano" : "☁️ Cloud · Gemini") +
    (aiMode === "demo" ? " · DEMO DATA" : "");
  badge.className = "badge " + (onDevice ? "on-device" : "in-cloud");
}

function showError(stepEl, err) {
  const e = stepEl.querySelector(".error");
  e.textContent = "Something went wrong: " + (err?.message ?? String(err));
  e.hidden = false;
}

function clearError(stepEl) {
  stepEl.querySelector(".error").hidden = true;
}

function needInputs(stepEl, names) {
  const missing = names.filter((n) => !fields[n].value.trim());
  if (missing.length) {
    showError(
      stepEl,
      new Error("Add your " + missing.join(" and ") + " above first.")
    );
    return false;
  }
  return true;
}

// ---- step runners ------------------------------------------------------------
const runners = {
  async tailor(stepEl) {
    if (!needInputs(stepEl, ["bullets", "job"])) return;
    const allowCloud = $("tailor-cloud-optin").checked;
    const res = await tailorBullets({
      bullets: fields.bullets.value,
      jobText: fields.job.value,
      allowCloud,
    });
    stepEl.querySelector(".output").textContent = res.text;
    setBadge(stepEl, res.inferenceSource, res.fallback);
  },

  async match(stepEl) {
    if (!needInputs(stepEl, ["job", "bullets"])) return;
    const res = await matchScore({
      jobText: fields.job.value,
      bulletsText: fields.bullets.value,
    });
    lastMatch = res.parsed;
    const out = stepEl.querySelector(".output");
    if (res.parsed) {
      const rows = (res.parsed.requirements ?? [])
        .map(
          (r) =>
            `<li><strong>${r.status.toUpperCase()}</strong> — ` +
            `${escapeHtml(r.requirement)}<br><em>${escapeHtml(r.evidence)}</em></li>`
        )
        .join("");
      out.innerHTML =
        `<p class="score">${res.parsed.score}/100</p>` +
        `<p>${escapeHtml(res.parsed.summary ?? "")}</p><ul>${rows}</ul>`;
    } else {
      out.textContent = res.text;
    }
    setBadge(stepEl, res.inferenceSource, res.fallback);
  },

  async interview(stepEl) {
    if (!needInputs(stepEl, ["job"])) return;
    if (!lastMatch) {
      showError(stepEl, new Error("Run step 2 (match score) first — prep is built from its gaps."));
      return;
    }
    const res = await interviewPrep({ match: lastMatch, jobText: fields.job.value });
    stepEl.querySelector(".output").textContent = res.text;
    setBadge(stepEl, res.inferenceSource, res.fallback);
  },

  async cover(stepEl) {
    if (!needInputs(stepEl, ["bullets"])) return;
    const res = await coverLetter({
      bullets: fields.bullets.value,
      jobTitle: fields.title.value,
    });
    stepEl.querySelector(".output").textContent = res.text;
    setBadge(stepEl, res.inferenceSource, res.fallback);
  },
};

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// ---- wiring ------------------------------------------------------------------
document.querySelectorAll("[data-run]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const stepEl = btn.closest(".step");
    clearError(stepEl);
    btn.disabled = true;
    btn.textContent = "Working…";
    try {
      // initializeDeviceModel must be called after a user gesture — this
      // click is that gesture (live mode only; demo mode simulates it).
      if (!deviceAvailable) {
        const prep = await prepareOnDevice();
        deviceAvailable = prep.available;
        $("device-status").textContent = prep.detail;
      }
      await runners[btn.dataset.run](stepEl);
      const result = stepEl.querySelector(".result");
      if (stepEl.querySelector(".error").hidden) result.hidden = false;
    } catch (err) {
      showError(stepEl, err);
    } finally {
      btn.disabled = false;
      btn.textContent = btn.textContent.replace("Working…", "").trim() ||
        { tailor: "Tailor bullets", match: "Score my match", interview: "Prepare questions", cover: "Draft cover letter" }[btn.dataset.run];
    }
  });
});

document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const pre = btn.closest(".result").querySelector(".output");
    await navigator.clipboard.writeText(pre.textContent);
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = "Copy"), 1500);
  });
});

// ---- boot ---------------------------------------------------------------------
(async () => {
  const banner = $("mode-banner");
  await initAI();
  if (aiMode === "demo") {
    banner.hidden = false;
    banner.textContent =
      "DEMO MODE — no Firebase project is connected yet, so AI results are " +
      "generated by a local mock behind the same interface. Badges show the " +
      "routing the live app will use. Nothing you type leaves this browser.";
    $("device-status").textContent =
      "Demo mode: on-device and cloud paths are simulated locally.";
  } else {
    banner.hidden = false;
    banner.className = "banner live";
    banner.textContent =
      "LIVE MODE — inference runs through Firebase AI Logic. If a step can't run live, it runs on the built-in local engine instead, and its badge says so.";
    $("device-status").textContent =
      "On-device model will be prepared on your first step (Chrome may download Gemini Nano).";
  }
})();

// ---- view router (home / studio / features are separate views) --------------
function route() {
  const name = (location.hash.replace(/^#\/?/, "") || "home").split("?")[0];
  const known = ["home", "studio", "features"];
  const active = known.includes(name) ? name : "home";
  document.querySelectorAll("[data-view]").forEach((v) => {
    v.hidden = v.dataset.view !== active;
  });
  document.querySelectorAll(".site-nav a[data-nav]").forEach((a) => {
    a.classList.toggle("nav-active", a.dataset.nav === active);
  });
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
