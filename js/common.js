/* Shared core: data access, persistent state (localStorage),
   Spanish speech, answer matching, routing, small UI helpers. */
(function () {
  "use strict";
  const D = window.ES_DATA;
  const App = (window.App = { views: {}, D });

  // ------------------------------------------------------------ dates
  const START = new Date(2026, 11, 1); // 01/12/2026
  App.dayNum = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  App.today = () => App.dayNum();
  App.isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  App.monthKey = (d = new Date()) => App.isoDay(d).slice(0, 7);

  // Phase 1 week plan (mirrors curriculum/phase_1.md). Later phases are added as they are detailed.
  App.WEEKS = [
    ["2026-11-30", 1, "Pronunciation and ser (soy, eres, es)", "Greetings, countries, numbers 0–20"],
    ["2026-12-07", 1, "Gender, articles, plurals, hay", "House, city, numbers to 100"],
    ["2026-12-14", 1, "Present tense of -ar verbs, question words", "Work and hobbies"],
    ["2026-12-21", 1, "Present tense of -er/-ir verbs, negation", "Family and Christmas"],
    ["2027-01-04", 1, "Ser vs estar", "Mood, description, the body"],
    ["2027-01-11", 1, "Tener, tener que, possessives", "Food and drink"],
    ["2027-01-18", 1, "Ir and ir a + infinitive", "Places and transport"],
    ["2027-01-25", 1, "Stem changers e→ie, o→ue, e→i", "Days and routine"],
    ["2027-02-01", 1, "Gustar and indirect pronouns", "Sport, music, film"],
    ["2027-02-08", 1, "Telling the time, dates", "Time words"],
    ["2027-02-15", 1, "Irregular yo forms, saber vs conocer", "Shopping, clothes, prices"],
    ["2027-02-22", 1, "Reflexive verbs", "Daily routine"],
    ["2027-03-01", 1, "Present continuous (estar + -ando)", "Weather and seasons"],
    ["2027-03-08", 1, "Adjective agreement, comparisons", "Describing people and places"],
    ["2027-03-15", 1, "Tener que, hay que, deber, poder + infinitive", "Travel and hotels"],
    ["2027-03-22", 1, "Review week", "Clear the Repaso backlog"],
    ["2027-03-29", 1, "Phase 1 checkpoint test", "—"],
  ];
  App.thisWeek = () => {
    const t = App.isoDay();
    let cur = null;
    for (const w of App.WEEKS) if (w[0] <= t) cur = w;
    if (!cur) return { before: true, start: App.WEEKS[0] };
    const n = App.WEEKS.indexOf(cur) + 1;
    return { n, grammar: cur[2], vocab: cur[3], phase: cur[1] };
  };

  // ------------------------------------------------------------ state
  const KEY = "azulejo.es.v1";
  const blank = () => ({
    settings: { phase: 1, newPerDay: 10, strictAccents: false, autoSpeak: true, rate: 0.95, boardWords: true },
    stats: { days: {}, mistakes: {}, best: {}, tests: {}, grupos: {}, xw: {}, sudoku: {} },
    srs: {},
    updated: { state: 0, srs: 0 },
  });
  function loadLocal() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      const s = JSON.parse(raw);
      const b = blank();
      return {
        settings: Object.assign(b.settings, s.settings || {}),
        stats: Object.assign(b.stats, s.stats || {}),
        srs: s.srs || {},
        updated: Object.assign(b.updated, s.updated || {}),
      };
    } catch (e) { return blank(); }
  }
  App.S = loadLocal();
  function saveLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(App.S)); } catch (e) { /* storage unavailable */ }
  }

  // Progress lives in this browser's storage. "Copy backup" in Settings moves it between devices.
  App.sync = { status: "local", db: null };
  App.save = (part = "state") => {
    const parts = part === "both" ? ["state", "srs"] : [part];
    const now = Date.now();
    parts.forEach((p) => { App.S.updated[p] = now; });
    saveLocal();
  };

  // ------------------------------------------------------------ activity tracking
  let lastTick = 0;
  App.activity = (kind, n = 1) => {
    const d = App.S.stats.days;
    const k = App.isoDay();
    const day = d[k] || (d[k] = { rev: 0, games: 0, sec: 0 });
    if (kind) day[kind] = (day[kind] || 0) + n;
    const now = Date.now();
    if (lastTick && now - lastTick < 90e3) day.sec += Math.round((now - lastTick) / 1000);
    lastTick = now;
  };
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => App.activity(null), { passive: true }));
  App.streak = () => {
    const d = App.S.stats.days;
    let n = 0;
    const t = new Date();
    if (!d[App.isoDay(t)]) t.setDate(t.getDate() - 1); // today not done yet: count up to yesterday
    while (d[App.isoDay(t)] && (d[App.isoDay(t)].rev || d[App.isoDay(t)].games)) { n++; t.setDate(t.getDate() - 1); }
    return n;
  };
  App.monthMinutes = () => {
    const m = App.monthKey();
    return Math.round(Object.entries(App.S.stats.days).filter(([k]) => k.startsWith(m)).reduce((a, [, v]) => a + (v.sec || 0), 0) / 60);
  };
  App.mistake = (key) => {
    const m = App.S.stats.mistakes;
    m[key] = (m[key] || 0) + 1;
    App.srsFlag && App.srsFlag(key);
  };

  // ------------------------------------------------------------ words
  // word tuple: [es, en, pos, gender, phase, category, rank]
  App.words = (maxPhase = App.S.settings.phase) => D.words.filter((w) => w[4] <= maxPhase);
  App.byRank = new Map(D.words.map((w) => [w[6], w]));
  App.byEs = new Map();
  D.words.forEach((w) => { if (!App.byEs.has(w[0])) App.byEs.set(w[0], w); });
  App.maxPhase = Math.max(...D.words.map((w) => w[4]));
  App.withArticle = (w) => {
    if (w[2] !== "n" || !w[3]) return w[0];
    if (w[3] === "mf") return `el / la ${w[0]}`;
    const plural = /[^aeiouáéíóú]s$|as$|os$|es$/.test(w[0]) && /(pantalones|zapatos|calcetines|padres|gafas|guantes|botas|vaqueros|rebajas|deberes|vacaciones|urgencias|gambas|calamares|croquetas|aceitunas)$/.test(w[0]);
    const fem = w[3] === "f";
    // feminine nouns starting with stressed a- take "el" (el agua, el hambre)
    if (fem && /^(agua|hambre|aula|alma|águila)$/.test(w[0])) return `el ${w[0]}`;
    if (plural) return `${fem ? "las" : "los"} ${w[0]}`;
    return `${fem ? "la" : "el"} ${w[0]}`;
  };

  // ------------------------------------------------------------ matching
  // Strip accents but keep ñ (U+0303 is the combining tilde). Escapes, not literal combining marks:
  // literal ones break the whole script if the file is ever decoded with the wrong charset.
  const PUNCT = /[¿?¡!.,;:"'«»]/g;
  App.fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-̂̄-ͯ]/g, "").normalize("NFC")
    .replace(PUNCT, "").replace(/\s+/g, " ").trim();
  App.clean = (s) => s.toLowerCase().normalize("NFC").replace(PUNCT, "").replace(/\s+/g, " ").trim();
  /** returns "exact" | "accent" (right apart from accents) | false */
  App.check = (given, answer) => {
    if (App.clean(given) === App.clean(answer)) return "exact";
    if (App.fold(given) === App.fold(answer)) return "accent";
    return false;
  };
  App.accepted = (res) => res === "exact" || (res === "accent" && !App.S.settings.strictAccents);

  // ------------------------------------------------------------ speech (device voice, es-ES)
  const synth = window.speechSynthesis;
  let voice = null, voice2 = null;
  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices();
    const es = vs.filter((v) => /^es[-_]ES/i.test(v.lang));
    // Best first: Edge's free neural voices, then iPhone's downloadable Spain voices, then any Spain voice.
    voice = es.find((v) => /natural/i.test(v.name)) || es.find((v) => /m[oó]nica|jorge|helena|paulina/i.test(v.name)) ||
      es[0] || vs.find((v) => v.lang && v.lang.startsWith("es")) || null;
    voice2 = es.find((v) => v !== voice && /natural/i.test(v.name) && /alvaro|álvaro/i.test(v.name)) ||
      es.find((v) => v !== voice && /natural/i.test(v.name)) || es.find((v) => v !== voice) || voice;
  }
  if (synth) { pickVoice(); synth.onvoiceschanged = pickVoice; }
  App.canSpeak = () => !!synth;
  App.hasSpanishVoice = () => !!voice;
  // iOS only lets a page speak after a tap, and can drop speech queued straight after cancel().
  // So: unlock speech with a silent utterance on the first tap, only cancel when something is
  // actually playing, and never wait forever for onend (Safari doesn't always fire it).
  let unlocked = false;
  function unlockSpeech() {
    if (unlocked || !synth) return;
    unlocked = true;
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; u.lang = "es-ES"; synth.speak(u); } catch (e) { /* ignore */ }
  }
  ["touchend", "click"].forEach((ev) => document.addEventListener(ev, unlockSpeech, { capture: true }));
  /** Resolves true if speech played, false if nothing could be heard. */
  App.speak = (text, opts = {}) => new Promise((resolve) => {
    if (!synth || !text) return resolve(false);
    let settled = false, started = false, t1, t2;
    const finish = (ok) => { if (settled) return; settled = true; clearTimeout(t1); clearTimeout(t2); resolve(ok); };
    let u;
    try {
      if (synth.speaking || synth.pending) synth.cancel();
      synth.resume();
      u = new SpeechSynthesisUtterance(text);
      u.lang = "es-ES";
      const vv = opts.voice || voice;
      if (vv) u.voice = vv;
      u.rate = opts.rate || App.S.settings.rate || 0.95;
      u.onstart = () => { started = true; };
      u.onend = () => finish(true);
      u.onerror = (e) => finish(!!(e && e.error === "interrupted"));
      synth.speak(u);
    } catch (e) { return resolve(false); }
    t1 = setTimeout(() => { if (!started && !synth.speaking) finish(false); }, 3000);
    t2 = setTimeout(() => finish(started || synth.speaking), 3000 + (text.length * 85) / u.rate);
  });
  /** Long text: one sentence at a time (Chrome's voices stop after ~15 s of one utterance). */
  let speakRun = 0;
  App.speakLong = async (text, opts = {}) => {
    const run = ++speakRun;
    const parts = (text.match(/[^.!?…]+[.!?…]*["»]?/g) || [text]).map((x) => x.trim()).filter(Boolean);
    let any = false;
    for (const p of parts) {
      if (run !== speakRun) return any;
      const ok = await App.speak(p, opts);
      if (!ok) return any;
      any = true;
    }
    return any;
  };
  /** Dialogue: [[speaker, text]]; the second speaker gets a second voice when the device has one. */
  App.speakLines = async (lines, opts = {}) => {
    const run = ++speakRun;
    const who = [];
    let any = false;
    for (const [spk, txt] of lines) {
      if (run !== speakRun) return any;
      if (!who.includes(spk)) who.push(spk);
      const ok = await App.speak(txt, Object.assign({}, opts, { voice: who.indexOf(spk) % 2 ? voice2 : voice }));
      if (!ok) return any;
      any = true;
    }
    return any;
  };
  /** Play a recorded clip. Resolves true when it played to the end, false if it couldn't play. */
  let clip = null;
  App.playClip = (src) => new Promise((resolve) => {
    App.stopSpeaking();
    const a = new Audio(src);
    clip = a;
    let started = false, done = false, t1, t2;
    const finish = (ok) => { if (done) return; done = true; clearTimeout(t1); clearTimeout(t2); resolve(ok); };
    a.onplaying = () => { started = true; };
    a.onloadedmetadata = () => { // never wait longer than the clip plus a margin (stalled network etc.)
      if (isFinite(a.duration)) { clearTimeout(t2); t2 = setTimeout(() => finish(started), (a.duration + 8) * 1000); }
    };
    a.onended = () => finish(true);
    a.onerror = () => finish(false);
    a.onpause = () => { if (!a.ended) finish(started); };
    t1 = setTimeout(() => { if (!started) { try { a.pause(); } catch (e) { /* ignore */ } finish(false); } }, 10000);
    t2 = setTimeout(() => finish(started), 120000);
    a.play().catch(() => finish(false));
  });
  App.stopSpeaking = () => {
    speakRun++;
    try { synth && synth.cancel(); } catch (e) { /* ignore */ }
    if (clip) { const c = clip; clip = null; try { c.pause(); } catch (e) { /* ignore */ } }
  };
  App.SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7l-1.2-1.2a3.3 3.3 0 0 0 0-4.6zM18.6 6a8.5 8.5 0 0 1 0 12l-1.2-1.2a6.8 6.8 0 0 0 0-9.6z"/></svg>';
  App.sayBtn = (text, label = "Listen") =>
    App.canSpeak() ? `<button class="say" data-say="${App.esc(text)}" aria-label="${label}: ${App.esc(text)}">${App.SPEAKER}</button>` : "";
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-say]");
    if (b) { e.preventDefault(); App.speak(b.dataset.say); }
  });

  // ------------------------------------------------------------ helpers
  App.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  App.shuffle = (a, rnd = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  App.rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let toastT;
  App.toast = (msg, ms = 1800) => {
    const t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms);
  };
  App.ACCENT_KEYS = ["á", "é", "í", "ó", "ú", "ñ", "ü", "¿", "¡"];
  App.accentRow = (inputId) =>
    `<div class="accents" data-for="${inputId}">${App.ACCENT_KEYS.map((k) => `<button type="button" data-k="${k}">${k}</button>`).join("")}</div>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".accents [data-k]");
    if (!b) return;
    const inp = document.getElementById(b.parentElement.dataset.for);
    if (!inp) return;
    const s = inp.selectionStart ?? inp.value.length, en = inp.selectionEnd ?? inp.value.length;
    inp.value = inp.value.slice(0, s) + b.dataset.k + inp.value.slice(en);
    inp.focus();
    inp.setSelectionRange(s + 1, s + 1);
  });
  App.NUM_WORDS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
  App.TENS = ["", "diez", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];

  // ------------------------------------------------------------ routing
  let current = null;
  const bar = () => document.getElementById("bar");
  App.setBar = (title, extraHtml = "") => {
    document.getElementById("barTitle").textContent = title;
    document.getElementById("barExtra").innerHTML = extraHtml;
    bar().hidden = false;
  };
  App.go = (name) => { if (location.hash !== "#" + name) location.hash = name; else App.route(true); };
  App.onHome = () => current === App.views.home;
  App.route = (force) => {
    const name = (location.hash || "").replace("#", "").split("/")[0] || "home";
    const v = App.views[name] || App.views.home;
    if (current && current.unmount) current.unmount();
    App.stopSpeaking();
    current = v;
    const el = document.getElementById("view");
    bar().hidden = v === App.views.home;
    el.innerHTML = "";
    window.scrollTo(0, 0);
    v.mount(el);
  };
  window.addEventListener("hashchange", () => App.route());
  App.start = () => {
    // Back goes to the screen this one belongs to (a game -> Games), otherwise home.
    document.getElementById("backBtn").addEventListener("click", () => App.go((current && current.parent) || "home"));
    App.route();
    registerSW();
  };

  // ------------------------------------------------------------ offline app (service worker)
  // New versions install in the background. The page switches over the next time it is on the
  // home screen, so a game or test in progress is never interrupted.
  let updateReady = false;
  function registerSW() {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    if (location.hostname === "127.0.0.1" && !/sw=1/.test(location.search)) return; // local testing
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController) return;
      updateReady = true;
      if (App.onHome()) location.reload();
    });
    window.addEventListener("hashchange", () => { if (updateReady && App.onHome()) location.reload(); });
  }
})();
