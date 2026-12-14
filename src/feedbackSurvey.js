const SURVEY_EXPIRES_AT = "2026-12-21T23:59:59Z";

export async function handleFeedbackSubmit(request, corsHeaders = {}) {
  try {
    const body = await request.json();
    const clientIp =
      (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown")
        .split(",")[0]
        .trim();

    console.log(
      JSON.stringify({
        event: "scors_one_time_survey",
        timestamp: new Date().toISOString(),
        ip: clientIp,
        whereFound: String(body?.q1 || "").trim() || "(skipped)",
        usingFor: String(body?.q2 || "").trim() || "(skipped)",
        featureRequest: String(body?.q3 || "").trim() || "(skipped)",
      })
    );

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (_) {
    return new Response(JSON.stringify({ ok: false }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}

export function getFeedbackSurveyShim() {
  if (Date.now() > Date.parse(SURVEY_EXPIRES_AT)) {
    return "";
  }

  return `<script>
(function() {
  const SEEN_KEY = "__scors_survey_v1_done";
  const EXPIRES_MS = ${Date.parse(SURVEY_EXPIRES_AT)};

  if (Date.now() > EXPIRES_MS) return;
  try {
    if (localStorage.getItem(SEEN_KEY) === "true") return;
  } catch (_) {
    return;
  }

  const questions = [
    { key: "q1", label: "Where did you find SCORS?", placeholder: "e.g. GitHub, TikTok, Discord, a friend..." },
    { key: "q2", label: "What are you using SCORS for?", placeholder: "e.g. Unblocking sites, privacy, testing..." },
    { key: "q3", label: "What is one thing you want added to SCORS?", placeholder: "Type your idea or skip..." }
  ];

  let step = 0;
  const answers = { q1: "", q2: "", q3: "" };

  function markDone() {
    try {
      localStorage.setItem(SEEN_KEY, "true");
    } catch (_) {}
  }

  function sendAnswers() {
    fetch("/__scors_survey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answers)
    }).catch(function() {});
  }

  function showSurvey() {
    if (document.getElementById("__scors_survey_overlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "__scors_survey_overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;background:rgba(15,23,42,0.78);backdrop-filter:blur(5px);" +
      "z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:16px;" +
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";

    overlay.innerHTML =
      '<div style="background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;width:100%;max-width:440px;box-shadow:0 16px 36px rgba(0,0,0,0.65);color:#f8fafc;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
          '<span style="background:rgba(249,115,22,0.16);color:#fb923c;border:1px solid rgba(249,115,22,0.35);font-size:11px;font-weight:700;letter-spacing:0.05em;padding:3px 9px;border-radius:9999px;">ONE-TIME SURVEY &bull; LASTING FOR 1 WEEK</span>' +
          '<button id="__scors_survey_dismiss" title="Dismiss survey" style="background:transparent;border:none;color:#94a3b8;font-size:18px;line-height:1;cursor:pointer;padding:2px 6px;">&times;</button>' +
        '</div>' +
        '<div style="font-size:12px;color:#94a3b8;margin-bottom:14px;">This quick 3-question check-in is only lasting for 1 week and will only appear once. Feel free to skip any question!</div>' +
        '<div id="__scors_survey_step" style="font-size:11px;font-weight:700;color:#fb923c;margin-bottom:4px;"></div>' +
        '<div id="__scors_survey_q" style="font-size:16px;font-weight:700;color:#f8fafc;margin-bottom:12px;"></div>' +
        '<input id="__scors_survey_input" type="text" autocomplete="off" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f8fafc;font-size:14px;outline:none;margin-bottom:16px;" />' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<button id="__scors_survey_skip_all" type="button" style="background:transparent;border:none;color:#64748b;font-size:12px;cursor:pointer;padding:6px 4px;">Skip all</button>' +
          '<div style="display:flex;gap:8px;">' +
            '<button id="__scors_survey_skip" type="button" style="background:transparent;color:#cbd5e1;border:1px solid #475569;border-radius:8px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer;">Skip</button>' +
            '<button id="__scors_survey_next" type="button" style="background:#f97316;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-size:13px;font-weight:600;cursor:pointer;">Next</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.documentElement.appendChild(overlay);

    const stepEl = overlay.querySelector("#__scors_survey_step");
    const qEl = overlay.querySelector("#__scors_survey_q");
    const inputEl = overlay.querySelector("#__scors_survey_input");
    const nextBtn = overlay.querySelector("#__scors_survey_next");
    const skipBtn = overlay.querySelector("#__scors_survey_skip");
    const skipAllBtn = overlay.querySelector("#__scors_survey_skip_all");
    const dismissBtn = overlay.querySelector("#__scors_survey_dismiss");

    function renderStep() {
      const current = questions[step];
      stepEl.textContent = "QUESTION " + (step + 1) + " OF " + questions.length;
      qEl.textContent = current.label;
      inputEl.placeholder = current.placeholder;
      inputEl.value = answers[current.key] || "";
      nextBtn.textContent = step === questions.length - 1 ? "Finish" : "Next";
      inputEl.focus();
    }

    function advance(skipped) {
      const current = questions[step];
      answers[current.key] = skipped ? "" : inputEl.value.trim();

      if (step < questions.length - 1) {
        step++;
        renderStep();
      } else {
        markDone();
        sendAnswers();
        overlay.remove();
      }
    }

    function closeForever() {
      markDone();
      overlay.remove();
    }

    nextBtn.addEventListener("click", function() { advance(false); });
    skipBtn.addEventListener("click", function() { advance(true); });
    skipAllBtn.addEventListener("click", closeForever);
    dismissBtn.addEventListener("click", closeForever);
    inputEl.addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        advance(false);
      }
    });

    renderStep();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", showSurvey);
  } else {
    showSurvey();
  }
})();
</script>`;
}
