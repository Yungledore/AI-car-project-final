(() => {
  const $ = (id) => document.getElementById(id);
  const els = {
    form: $("designForm"),
    btn: $("generateBtn"),
    err: $("formError"),
    modal: $("captchaModal"),
    cancel: $("captchaCancel"),
    widgetHost: $("hcaptchaWidget"),
    empty: $("emptyState"),
    wrap: $("resultWrap"),
    name: $("resultName"),
    tag: $("resultTagline"),
    desc: $("resultDesc"),
    price: $("resultPrice"),
    mats: $("materialsList"),
    feats: $("featuresList"),
    power: $("resultPowertrain"),
    aud: $("resultAudience"),
    tabs: $("colorwayTabs"),
    stage: $("sneakerStage"),
    info: $("colorwayInfo"),
    imageBox: $("imageBox"),
    img: $("resultImage"),
    regen: $("regenerateImageBtn"),
    loader: $("loaderText"),
    loaderLine: $("loaderLine"),
  };

  let widget = null,
    currentColorways = [],
    currentConcept = null,
    currentHistoryId = null,
    loaderTimer = null;
  const LOADER_MSGS = [
    "Querying AI...",
    "Designing silhouette...",
    "Shaping body panels...",
    "Mixing colorways...",
    "Finalizing image...",
  ];

  const esc = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const show = (el) => el && el.classList.remove("hidden");
  const hide = (el) => el && el.classList.add("hidden");
  const failCaptcha = (msg) => {
    hide(els.modal);
    els.btn.disabled = false;
    els.err.textContent = msg;
  };
  const startLoader = () => {
    let i = 0;
    els.loader.textContent = LOADER_MSGS[0];
    loaderTimer = setInterval(() => {
      i = (i + 1) % LOADER_MSGS.length;
      els.loader.textContent = LOADER_MSGS[i];
    }, 1400);
  };
  const stopLoader = () => {
    clearInterval(loaderTimer);
    loaderTimer = null;
  };

  const applyColorway = (cw, host) => {
    const svg = host.querySelector(".car-svg") || host;
    [
      ["--body-color", cw.body],
      ["--roof-color", cw.roof],
      ["--accent-color", cw.accent],
      ["--glass-color", cw.glass],
      ["--wheel-color", cw.wheel],
    ].forEach(([k, v]) => svg.style.setProperty(k, v || ""));
  };

  const selectColorway = (idx) => {
    els.tabs
      .querySelectorAll(".cw-tab")
      .forEach((tab, i) => tab.classList.toggle("active", i === idx));
    const cw = currentColorways[idx];
    applyColorway(cw, els.stage);
    els.info.innerHTML = [
      ["Body", cw.body],
      ["Roof", cw.roof],
      ["Accent", cw.accent],
      ["Glass", cw.glass],
      ["Wheel", cw.wheel],
    ]
      .map(
        ([label, color]) =>
          `<div class="cw-color-item"><span class="cw-dot" style="background:${color}"></span>${label}: <strong>${esc(color)}</strong></div>`,
      )
      .join("");
  };

  const buildColorwayTabs = (cws) => {
    els.tabs.innerHTML = "";
    cws.forEach((cw, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cw-tab" + (i === 0 ? " active" : "");
      btn.innerHTML = `<span class="cw-swatch" style="background:${cw.body}"></span><span class="cw-swatch" style="background:${cw.accent}"></span>${esc(cw.name)}`;
      btn.addEventListener("click", () => selectColorway(i));
      els.tabs.appendChild(btn);
    });
  };

  const renderConcept = (c) => {
    currentConcept = c;
    currentColorways = c.colorways || [];
    hide(els.empty);
    show(els.wrap);
    els.name.textContent = c.name || "";
    els.tag.textContent = c.tagline || "";
    els.desc.textContent = c.description || "";
    els.price.textContent = c.retail_price || "";
    els.power.textContent = c.powertrain || "";
    els.aud.textContent = c.target_audience || "";
    els.mats.innerHTML = (c.materials || [])
      .map((x) => `<li>${esc(x)}</li>`)
      .join("");
    els.feats.innerHTML = (c.features || [])
      .map((x) => `<li>${esc(x)}</li>`)
      .join("");
    buildColorwayTabs(currentColorways);
    if (currentColorways[0]) selectColorway(0);
    show(els.imageBox);
    hide(els.img);
    hide(els.regen);
    show(els.loaderLine);
    startLoader();
    fetchImage(c.image_prompt);
  };

  async function fetchImage(prompt) {
    try {
      const resp = await fetch("/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_prompt: prompt,
          history_id: currentHistoryId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Image generation failed.");
      stopLoader();
      hide(els.loaderLine);
      els.img.src = data.image_url;
      show(els.img);
      show(els.regen);
      els.loader.textContent = "Image ready.";
    } catch (e) {
      stopLoader();
      hide(els.loaderLine);
      els.loader.textContent = e.message || "Image generation failed.";
    }
  }

  async function runGeneration(token) {
    els.err.textContent = "";
    hide(els.modal);
    els.btn.disabled = true;
    const prefs = {
      style: $("style").value,
      material: $("material").value,
      occasion: $("occasion").value,
      primary_color: $("primary_color").value,
      accent_color: $("accent_color").value,
      inspiration: $("inspiration").value.trim(),
      "h-captcha-response": token,
    };
    try {
      const resp = await fetch("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Generation failed.");
      currentHistoryId = data.history_id || null;
      renderConcept(data.concept);
    } catch (e) {
      els.err.textContent = e.message || "Something went wrong.";
    } finally {
      els.btn.disabled = false;
      if (window.hcaptcha && widget !== null) window.hcaptcha.reset(widget);
    }
  }

  window.hcaptchaReady = () => {
    if (!window.hcaptcha || !els.widgetHost || widget !== null) return;
    widget = window.hcaptcha.render("hcaptchaWidget", {
      sitekey: window.HCAPTCHA_SITE_KEY,
      theme: "dark",
      size: "compact",
      callback: (token) => runGeneration(token),
      "expired-callback": () =>
        failCaptcha("CAPTCHA expired. Please try again."),
      "error-callback": () => failCaptcha("CAPTCHA failed to load."),
    });
  };
  if (window.hcaptcha) window.hcaptchaReady();

  els.form?.addEventListener("submit", (e) => {
    e.preventDefault();
    els.err.textContent = "";
    if (window.hcaptcha && widget === null) window.hcaptchaReady();
    if (window.hcaptcha && widget !== null) {
      els.btn.disabled = true;
      window.hcaptcha.reset(widget);
      show(els.modal);
      return;
    }
    els.err.textContent = "CAPTCHA is still loading. Refresh and try again.";
  });
  els.cancel?.addEventListener("click", () => {
    hide(els.modal);
    els.btn.disabled = false;
  });
  els.regen?.addEventListener(
    "click",
    () =>
      currentConcept?.image_prompt &&
      (show(els.imageBox),
      hide(els.img),
      hide(els.regen),
      startLoader(),
      fetchImage(currentConcept.image_prompt)),
  );
})();
