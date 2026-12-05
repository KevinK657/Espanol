/* Prueba: the full monthly / placement test in one place.
   Parts: 1 vocabulary (type the English) · 2 grammar (type the Spanish) · 3 listening (recorded audio
   or the device voice, multiple choice) · 4 speaking (spoken interview + 2-minute task, recorded on the
   device, self-scored with the rubric). Progress is saved after every answer, so a test can be left
   and resumed. The results screen gives the scores.csv row and a report to paste to Claude. */
(function () {
  "use strict";
  const A = window.App;
  const PARTS = [
    ["vocab", "Vocabulary", "Type the English meaning", 8],
    ["grammar", "Grammar", "Type the missing Spanish", 10],
    ["listening", "Listening", "Listen, then answer", 10],
    ["speaking", "Speaking", "Answer questions out loud, then talk for 2 minutes", 8],
  ];
  const RUBRIC = [
    ["fluency", "Fluency", ["Single words, long silences", "Short phrases, many pauses", "Links sentences with y, pero, porque; pauses to plan", "Keeps going for 1–2 minutes", "Fluent and spontaneous"]],
    ["accuracy", "Accuracy", ["Mostly broken; verbs not conjugated", "Present tense mostly right on familiar topics", "Present and past mostly controlled", "Good control of the main tenses", "Rare errors"]],
    ["range", "Range", ["Memorised phrases only", "Basic personal topics", "Routine, past events, plans", "Opinions, stories, explanations", "Abstract topics"]],
    ["pron", "Pronunciation", ["Often not understood", "Understood with effort; English vowels", "Clearly understood; some English sounds", "Natural rhythm", "Clear and natural"]],
    ["interaction", "Interaction", ["Understands only slow, repeated questions", "Needs slow speech and repetition", "Handles everyday exchanges", "Follows natural speech on familiar topics", "Follows native speed"]],
  ];
  let el, T, R, view = {};

  // ------------------------------------------------------------ state
  const tests = () => (A.D.tests || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  function rec(id) {
    const all = A.S.stats.exams || (A.S.stats.exams = {});
    return all[id] || (all[id] = { parts: {} });
  }
  const save = () => A.save("state");
  const partDone = (p) => !!(R.parts[p] && R.parts[p].done);
  const has = (t, p) => p === "vocab" ? !!t.vocab : p === "grammar" ? !!t.grammar : p === "listening" ? !!t.listening : !!t.speaking;
  const partsOf = (t) => PARTS.filter(([p]) => has(t, p));
  A.testStatus = (t) => {
    const r = (A.S.stats.exams || {})[t.id];
    const n = partsOf(t).length;
    const d = r ? partsOf(t).filter(([p]) => r.parts[p] && r.parts[p].done).length : 0;
    return { done: d, total: n };
  };

  // ------------------------------------------------------------ list
  function renderList() {
    A.setBar("Tests");
    el.innerHTML = `
      <div class="stack">
        <p class="muted" style="margin:0">Each test has four parts: vocabulary, grammar, listening and speaking. Do them in one sitting (about 35 minutes) or one at a time. Your answers save as you go.</p>
        ${tests().map((t) => {
          const s = A.testStatus(t);
          return `<button class="game wide ${s.done === s.total ? "done" : ""}" data-t="${t.id}">
            <span><span class="name">${A.esc(t.title)}</span><br><span class="what">Level ${A.esc(t.level)} · take it on ${fmtDate(t.date)}</span></span>
            <span class="status">${s.done === s.total ? "Done ✓" : s.done ? `${s.done} of ${s.total} parts` : "Start"}</span></button>`;
        }).join("")}
        <p class="muted small" style="margin:0">On a PC, use Chrome or Edge, and headphones for the listening part. Your phone and PC keep separate progress, so do each test on one device.</p>
      </div>`;
    el.querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => openTest(b.dataset.t)));
  }
  const fmtDate = (iso) => iso.split("-").reverse().join("/");

  function openTest(id) {
    T = A.D.tests.find((t) => t.id === id);
    R = rec(id);
    if (!R.started) { R.started = A.isoDay(); save(); }
    renderOverview();
  }

  // ------------------------------------------------------------ overview
  function renderOverview() {
    A.setBar(T.title);
    const parts = partsOf(T);
    const next = parts.find(([p]) => !partDone(p));
    const anyDone = parts.some(([p]) => partDone(p));
    el.innerHTML = `
      <div class="stack">
        <p style="margin:0">${A.esc(T.intro || "")}</p>
        <div class="steps">${parts.map(([p, name, what, min], i) => `
          <button class="step ${partDone(p) ? "done" : ""}" data-p="${p}">
            <span class="n">${partDone(p) ? "✓" : i + 1}</span>
            <span><b>${name}</b><br><span class="muted small">${what} · about ${min} min</span></span>
            <span class="small">${partDone(p) ? summary(p) : R.parts[p] ? "Continue" : ""}</span>
          </button>`).join("")}</div>
        ${next ? `<button class="btn saffron big-btn" id="go">${anyDone ? "Continue" : "Start the test"}: ${next[1]}</button>` : ""}
        ${anyDone ? `<button class="btn ${next ? "ghost" : ""}" id="res">${next ? "Results so far" : "See your results"}</button>` : ""}
        <button class="linkbtn" id="all">All tests</button>
      </div>`;
    el.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => openPart(b.dataset.p)));
    const g = el.querySelector("#go"); if (g) g.addEventListener("click", () => openPart(next[0]));
    const r = el.querySelector("#res"); if (r) r.addEventListener("click", renderResults);
    el.querySelector("#all").addEventListener("click", renderList);
  }
  function summary(p) {
    const s = R.parts[p];
    if (p === "vocab") { const e = vocabEstimate(s.scores); return `~${Math.round(e.est)} words`; }
    if (p === "grammar") return `${s.right}/${s.total}`;
    if (p === "listening") return `${s.right}/${s.total}`;
    if (p === "speaking") return s.mean ? `${s.mean.toFixed(1)} / 5` : "Done";
    return "";
  }
  function openPart(p) {
    A.stopSpeaking();
    window.scrollTo(0, 0);
    ({ vocab: vocabStart, grammar: grammarStart, listening: listenStart, speaking: speakStart })[p]();
  }
  function partDoneNext(p) {
    R.parts[p].done = true; save();
    A.activity("games");
    const parts = partsOf(T);
    const i = parts.findIndex(([q]) => q === p);
    const next = parts.slice(i + 1).find(([q]) => !partDone(q)) || parts.find(([q]) => !partDone(q));
    return next;
  }
  function partFooter(p) {
    const next = partDoneNext(p);
    return `<div class="row center">${next ? `<button class="btn saffron" id="nextPart">Next: ${next[1]}</button>` : `<button class="btn saffron" id="toRes">See your results</button>`}
      <button class="btn ghost" id="toOv">Back to the test</button></div>`;
  }
  function bindFooter() {
    const n = el.querySelector("#nextPart");
    if (n) n.addEventListener("click", () => { const nx = partsOf(T).find(([q]) => !partDone(q)); openPart(nx[0]); });
    const r = el.querySelector("#toRes"); if (r) r.addEventListener("click", renderResults);
    el.querySelector("#toOv").addEventListener("click", renderOverview);
  }
  const progressBar = (i, n) => `<div class="progress" aria-hidden="true"><i style="width:${Math.round((i / n) * 100)}%"></i></div>`;

  // ------------------------------------------------------------ 1. vocabulary
  const vocabItems = () => T.vocab.bands.flatMap((b, bi) => b.words.map((w) => ({ es: w[0], en: w[1], band: bi })));
  function vocabStart() {
    const s = R.parts.vocab;
    if (T.vocab.logged && !s) return vocabLoggedChoice();
    if (!s || s.done) { R.parts.vocab = { answers: [], extra: {} }; save(); }
    vocabNext();
  }
  function vocabLoggedChoice() {
    A.setBar("Part 1: Vocabulary");
    el.innerHTML = `<div class="stack"><p class="note" style="margin:0">${A.esc(T.vocab.loggedNote)}</p>
      <button class="btn saffron" id="useLogged">Use my scores (${T.vocab.logged.join(", ")} out of 20)</button>
      <button class="btn ghost" id="retake">Retake it here</button></div>`;
    el.querySelector("#useLogged").addEventListener("click", () => {
      R.parts.vocab = { scores: T.vocab.logged.map((k, i) => [k, T.vocab.bands[i].words.length]), logged: true };
      el.innerHTML = `<div class="stack"><p style="margin:0">Saved.</p>${partFooter("vocab")}</div>`; bindFooter();
    });
    el.querySelector("#retake").addEventListener("click", () => { R.parts.vocab = { answers: [], extra: {} }; save(); vocabNext(); });
  }
  function vocabNext() {
    const items = vocabItems();
    const s = R.parts.vocab;
    const i = s.answers.length;
    if (i >= items.length) return vocabReview();
    const it = items[i];
    const b = T.vocab.bands[it.band];
    A.setBar("Part 1: Vocabulary", `<span class="chip">${i + 1} / ${items.length}</span>`);
    el.innerHTML = `
      <div class="stack">
        ${progressBar(i, items.length)}
        <div class="card" style="min-height:170px">
          <div class="meta">Words ranked ${b.lo}–${b.hi} by frequency</div>
          <div class="front" lang="es">${A.esc(it.es)}</div>
        </div>
        <input class="field" id="vin" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="English meaning">
        <div class="row center"><button class="btn ghost" id="dk">Don't know</button><button class="btn" id="ok">Next</button></div>
        <p class="muted small" style="margin:0;text-align:center">Any correct meaning counts. You'll check anything the app can't match at the end.</p>
        ${i ? `<button class="linkbtn" id="undo">← Change the last answer</button>` : ""}
      </div>`;
    const inp = el.querySelector("#vin");
    inp.focus();
    const go = (v) => { s.answers.push(v.trim()); save(); vocabNext(); };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(inp.value); } });
    el.querySelector("#ok").addEventListener("click", () => go(inp.value));
    el.querySelector("#dk").addEventListener("click", () => go(""));
    const u = el.querySelector("#undo"); if (u) u.addEventListener("click", () => { s.answers.pop(); save(); vocabNext(); });
  }
  const normEn = (s) => A.fold(s).replace(/\([^)]*\)/g, " ").replace(/[-/']/g, " ").replace(/^(to be|to|the|a|an)\s+/, "").replace(/\s+/g, " ").trim();
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function autoMatch(given, key) {
    const g = normEn(given);
    if (!g) return false;
    return key.split(/[;,]/).map(normEn).filter(Boolean).some((k) =>
      k === g || k.replace(/\s/g, "") === g.replace(/\s/g, "") || (g.length >= 5 && lev(g, k) <= 1) ||
      (g.length >= 4 && (" " + k + " ").includes(" " + g + " ") && g.split(" ").length >= k.split(" ").length - 1));
  }
  function vocabReview() {
    const items = vocabItems();
    const s = R.parts.vocab;
    s.auto = items.map((it, i) => autoMatch(s.answers[i], it.en));
    const unsure = items.map((it, i) => i).filter((i) => !s.auto[i] && s.answers[i]);
    A.setBar("Part 1: Vocabulary", "");
    el.innerHTML = `
      <div class="stack">
        <h2>Check these answers</h2>
        ${unsure.length ? `<p class="muted small" style="margin:0">The app couldn't match these to the answer key. Tick the ones where you had the right meaning.</p>
        ${unsure.map((i) => `<label class="panel judge"><input type="checkbox" data-i="${i}" ${s.extra[i] ? "checked" : ""}>
          <span><b lang="es">${A.esc(items[i].es)}</b><br>You wrote: <i>${A.esc(s.answers[i])}</i><br><span class="muted small">Key: ${A.esc(items[i].en)}</span></span></label>`).join("")}`
          : `<p class="muted" style="margin:0">Nothing to check: every answer was either matched or left blank.</p>`}
        <button class="btn saffron" id="fin">Finish the vocabulary part</button>
      </div>`;
    el.querySelectorAll("[data-i]").forEach((c) => c.addEventListener("change", () => { s.extra[c.dataset.i] = c.checked; save(); }));
    el.querySelector("#fin").addEventListener("click", () => {
      s.right = items.map((it, i) => !!(s.auto[i] || s.extra[i]));
      s.scores = T.vocab.bands.map((b, bi) => [items.filter((it, i) => it.band === bi && s.right[i]).length, b.words.length]);
      items.forEach((it, i) => { if (!s.right[i]) A.mistake("es:" + it.es); });
      const e = vocabEstimate(s.scores);
      el.innerHTML = `<div class="stack"><div class="panel stack" style="text-align:center">
          <div class="big">${Math.round(e.est)}</div><p style="margin:0">estimated words known (95% CI ${Math.round(e.lo)}–${Math.round(e.hi)})</p>
          <p class="muted small" style="margin:0">${s.scores.map((sc, bi) => `Band ${T.vocab.bands[bi].lo}–${T.vocab.bands[bi].hi}: ${sc[0]}/${sc[1]}`).join(" · ")}</p></div>
          <p class="muted small" style="margin:0">Missed words have been added to Repaso.</p>
          ${partFooter("vocab")}</div>`;
      bindFooter();
    });
  }
  /** Stratified estimate, same as progress/progress.py vocab. scores: [[correct, asked] per band]. */
  function vocabEstimate(scores, t = T) {
    let est = 0, v = 0;
    const total = Math.max(...A.D.words.map((w) => w[6]));
    scores.forEach(([k, n], bi) => {
      const b = t.vocab.bands[bi] || { lo: 1, hi: n };
      const N = b.hi - b.lo + 1;
      const p = k / n, pa = (k + 0.5) / (n + 1);
      est += N * p;
      v += (N * N * pa * (1 - pa) / n) * (1 - n / N);
    });
    const sd = Math.sqrt(v);
    return { est, lo: Math.max(0, est - 1.96 * sd), hi: Math.min(total, est + 1.96 * sd) };
  }

  /** Latest vocabulary estimate and speaking score on this device, for the home dashboard.
      Falls back to the placement vocabulary already logged in the test data. */
  A.latestResults = () => {
    const ex = A.S.stats.exams || {};
    const byNew = tests();
    let vocab = null, speaking = null;
    for (const t of byNew) {
      const r = ex[t.id];
      if (!vocab && r && r.parts.vocab && r.parts.vocab.done) vocab = { est: vocabEstimate(r.parts.vocab.scores, t).est, title: t.title };
      if (!speaking && r && r.parts.speaking && r.parts.speaking.done && r.parts.speaking.mean) speaking = { mean: r.parts.speaking.mean, title: t.title };
    }
    if (!vocab) {
      const t = byNew.find((x) => x.vocab && x.vocab.logged);
      if (t) vocab = { est: vocabEstimate(t.vocab.logged.map((k, i) => [k, t.vocab.bands[i].words.length]), t).est, title: t.title };
    }
    const titles = [...new Set([vocab && vocab.title, speaking && speaking.title].filter(Boolean))];
    return { vocab, speaking, from: titles.length === 1 ? `your ${titles[0].replace(/ test$/i, "")} test` : "your latest tests" };
  };

  // ------------------------------------------------------------ 2. grammar
  const gItems = () => T.grammar.sections.flatMap((s) => s.items);
  function grammarStart() {
    if (!R.parts.grammar || R.parts.grammar.done) { R.parts.grammar = { answers: {}, extra: {} }; save(); }
    grammarForm();
  }
  function grammarForm() {
    const s = R.parts.grammar;
    let k = -1;
    A.setBar("Part 2: Grammar");
    el.innerHTML = `
      <div class="stack">
        <p class="muted small" style="margin:0">${A.esc(T.grammar.intro || "")} Press Enter to move to the next question.</p>
        <div class="accents sticky-acc" id="acc">${A.ACCENT_KEYS.map((c) => `<button type="button" data-c="${c}" tabindex="-1">${c}</button>`).join("")}</div>
        ${T.grammar.sections.map((sec) => `<div class="stack" style="gap:8px"><h2>${A.esc(sec.title)}</h2>${sec.items.map((it) => {
          k++;
          return `<label class="gq" for="g${k}"><span class="qn">${k + 1}</span><span class="qt" lang="es">${A.esc(it.q)}${it.hint ? ` <span class="muted small">(${A.esc(it.hint)})</span>` : ""}</span>
            <input class="field" id="g${k}" data-k="${k}" autocomplete="off" autocapitalize="off" spellcheck="false" lang="es" value="${A.esc(s.answers[k] || "")}" ${it.open ? 'placeholder="Write the sentence"' : ""}></label>`;
        }).join("")}</div>`).join("")}
        <button class="btn saffron" id="mark">Mark my answers</button>
      </div>`;
    let last = null;
    const inputs = [...el.querySelectorAll("input[data-k]")];
    inputs.forEach((inp, i) => {
      inp.addEventListener("focus", () => (last = inp));
      inp.addEventListener("input", () => { s.answers[inp.dataset.k] = inp.value; save(); });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); (inputs[i + 1] || el.querySelector("#mark")).focus(); } });
    });
    el.querySelector("#acc").addEventListener("pointerdown", (e) => e.preventDefault()); // keep the field focused
    el.querySelector("#acc").addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]");
      if (!b || !last) return;
      const st = last.selectionStart != null ? last.selectionStart : last.value.length, en = last.selectionEnd != null ? last.selectionEnd : last.value.length;
      last.value = last.value.slice(0, st) + b.dataset.c + last.value.slice(en);
      last.focus(); last.setSelectionRange(st + 1, st + 1);
      s.answers[last.dataset.k] = last.value; save();
    });
    el.querySelector("#mark").addEventListener("click", grammarMark);
  }
  function gradeOne(given, it) {
    let best = false;
    for (const a of it.answers) {
      const r = A.check(given || "", a);
      if (r === "exact") return "exact";
      if (r === "accent") best = "accent";
    }
    return best;
  }
  function grammarMark() {
    const s = R.parts.grammar;
    const items = gItems();
    s.res = items.map((it, k) => gradeOne(s.answers[k], it));
    const rightAt = (k) => A.accepted(s.res[k]) || !!s.extra[k];
    A.setBar("Part 2: Grammar");
    el.innerHTML = `
      <div class="stack">
        <h2>Your answers</h2>
        ${items.map((it, k) => {
          const r = s.res[k], ok = rightAt(k);
          return `<div class="panel mark ${ok ? "ok" : "bad"}"><div><b>${k + 1}.</b> <span lang="es">${A.esc(it.q)}</span></div>
            <div>You: <i>${A.esc(s.answers[k] || "(blank)")}</i> ${ok ? "✓" : "✗"}${r === "accent" ? ` <span class="small">Watch the accent: <b>${A.esc(it.answers[0])}</b></span>` : ""}</div>
            ${!ok || s.extra[k] ? `<div class="small">Answer: <b lang="es">${A.esc(it.answers[0])}</b></div>` : ""}
            ${it.open && !A.accepted(r) && s.answers[k] ? `<label class="opt small"><input type="checkbox" data-x="${k}" ${s.extra[k] ? "checked" : ""}> My sentence is also correct</label>` : ""}
          </div>`;
        }).join("")}
        <div class="row center"><button class="btn ghost" id="edit">Change answers</button><button class="btn saffron" id="fin">Finish the grammar part</button></div>
      </div>`;
    el.querySelectorAll("[data-x]").forEach((c) => c.addEventListener("change", () => { s.extra[c.dataset.x] = c.checked; save(); grammarMark(); }));
    el.querySelector("#edit").addEventListener("click", grammarForm);
    el.querySelector("#fin").addEventListener("click", () => {
      s.right = items.filter((it, k) => rightAt(k)).length;
      s.total = items.length;
      s.wrong = items.map((it, k) => k).filter((k) => !rightAt(k));
      const pct = Math.round((s.right / s.total) * 100);
      let extra = "";
      if (T.grammar.scoreNote) extra = `<p class="note" style="margin:0">${A.esc(T.grammar.scoreNote)}${T.kind === "placement" ? ` You got <b>${items.slice(0, 15).filter((it, k) => rightAt(k)).length} of 15</b> on questions 1–15.` : ""}</p>`;
      el.innerHTML = `<div class="stack"><div class="panel stack" style="text-align:center"><div class="big">${pct}%</div>
        <p style="margin:0">${s.right} of ${s.total} correct</p></div>${extra}${partFooter("grammar")}</div>`;
      bindFooter();
    });
  }

  // ------------------------------------------------------------ 3. listening
  function listenStart() {
    if (!R.parts.listening || R.parts.listening.done) { R.parts.listening = { pi: 0, plays: [], answers: [], read: false }; save(); }
    listenPassage();
  }
  function listenPassage() {
    const s = R.parts.listening;
    const L = T.listening, P = L.passages[s.pi];
    const maxPlays = 1 + (L.replays || 0);
    const plays = s.plays[s.pi] || 0;
    const ans = s.answers[s.pi] || (s.answers[s.pi] = P.questions.map(() => -1));
    A.setBar("Part 3: Listening", `<span class="chip">${s.pi + 1} / ${L.passages.length}</span>`);
    el.innerHTML = `
      <div class="stack">
        ${progressBar(s.pi, L.passages.length)}
        <div class="row" style="justify-content:space-between"><span class="chip saffron">${A.esc(P.title)}</span><span class="muted small">Level ${A.esc(P.level || T.level)}</span></div>
        ${s.pi === 0 && plays === 0 ? `<p class="muted small" style="margin:0">Read the questions after the first listen. You can play each recording ${maxPlays} times. ${P.audio ? "" : "This passage is read by your device's Spanish voice."}</p>` : ""}
        <button class="btn saffron big-btn" id="play" ${plays >= maxPlays ? "disabled" : ""}>${plays === 0 ? "▶ Listen" : plays < maxPlays ? `▶ Listen again (${maxPlays - plays} left)` : "No plays left"}</button>
        <div id="snd"></div>
        ${view.showText ? `<p class="panel" lang="es" style="margin:0">${A.esc(P.text)}</p>` : ""}
        <div class="stack" ${plays === 0 ? "hidden" : ""}>
          ${P.questions.map((q, qi) => `<div class="q"><b>${qi + 1}. ${A.esc(q.q)}</b><div class="opts">${q.options.map((o, oi) =>
            `<button data-q="${qi}" data-o="${oi}" aria-pressed="${ans[qi] === oi}">${A.esc(o)}</button>`).join("")}</div></div>`).join("")}
          <button class="btn" id="nextP" ${ans.includes(-1) ? "disabled" : ""}>${s.pi < L.passages.length - 1 ? "Next recording" : "Finish the listening part"}</button>
        </div>
      </div>`;
    el.querySelector("#play").addEventListener("click", async () => {
      const b = el.querySelector("#play");
      b.disabled = true; b.textContent = "Playing…";
      const ok = await playPassage(P);
      if (ok) { s.plays[s.pi] = plays + 1; save(); listenPassage(); }
      else {
        b.disabled = false; b.textContent = "▶ Try again";
        el.querySelector("#snd").innerHTML = `<div class="note stack" style="gap:6px"><b>No sound came out.</b>
          <span>Turn the volume up. On iPhone, also turn off silent mode. That attempt didn't use up a play.</span>
          <button class="btn ghost" id="readIt">Read the text instead (this won't count as a listening score)</button></div>`;
        el.querySelector("#readIt").addEventListener("click", () => { view.showText = true; s.read = true; s.plays[s.pi] = Math.max(1, plays); save(); listenPassage(); });
      }
    });
    el.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { ans[+b.dataset.q] = +b.dataset.o; save(); listenPassage(); }));
    el.querySelector("#nextP").addEventListener("click", () => {
      view.showText = false;
      if (s.pi < L.passages.length - 1) { s.pi++; save(); listenPassage(); window.scrollTo(0, 0); } else listenFinish();
    });
  }
  async function playPassage(P) {
    if (P.audio) { const ok = await A.playClip(P.audio); if (ok) return true; }
    if (P.lines) return A.speakLines(P.lines, { rate: 0.9 });
    return A.speakLong(P.text, { rate: 0.9 });
  }
  function listenFinish() {
    const s = R.parts.listening;
    let right = 0, total = 0;
    T.listening.passages.forEach((p, i) => p.questions.forEach((q, j) => { total++; if (s.answers[i][j] === q.answer) right++; }));
    s.right = right; s.total = total;
    const pct = Math.round((right / total) * 100);
    if (!s.read) A.S.stats.tests[T.id] = { pct, right, total, date: A.isoDay() };
    el.innerHTML = `
      <div class="stack">
        <div class="panel stack" style="text-align:center"><div class="big">${pct}%</div>
          <p style="margin:0">${right} of ${total} correct${s.read ? ". You read some of the text, so this isn't a true listening score." : ""}</p></div>
        ${T.listening.passages.map((p, i) => `<details class="panel"><summary><b>${A.esc(p.title)}</b>: see the text and answers</summary>
          <p lang="es">${A.esc(p.text)}</p>
          ${p.questions.map((q, j) => `<div class="small">${s.answers[i][j] === q.answer ? "✓" : "✗"} ${A.esc(q.q)} <b>${A.esc(q.options[q.answer])}</b></div>`).join("")}</details>`).join("")}
        ${partFooter("listening")}
      </div>`;
    bindFooter();
  }

  // ------------------------------------------------------------ 4. speaking
  let rec4 = null; // { mr, chunks, stream, sr, transcript }
  const clips = {}; // in-memory recordings for this session: { interview: {url, blob, ext}, task: {...} }
  function speakStart() {
    if (!R.parts.speaking || R.parts.speaking.done) { R.parts.speaking = { step: "intro", scores: {}, transcript: "" }; save(); }
    speakRender();
  }
  const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function speakRender() {
    const s = R.parts.speaking, S = T.speaking;
    A.setBar("Part 4: Speaking");
    if (s.step === "intro") {
      el.innerHTML = `
        <div class="stack">
          <div class="panel stack">
            <b>How this part works</b>
            <span>1. <b>Interview:</b> you'll hear ${S.interview.length} questions in Spanish. Answer each one out loud in a sentence or two, then tap Next.</span>
            <span>2. <b>Talk for 2 minutes</b> on a topic. You get a minute to think first, with ideas and useful phrases on screen.</span>
            <span>3. <b>Score yourself</b> with the rubric, and copy a report for Claude to mark.</span>
          </div>
          ${canRecord() ? `<p class="muted small" style="margin:0">Your answers are recorded on this device so you can listen back. Allow the microphone when asked. Nothing is uploaded.</p>`
            : `<p class="note" style="margin:0">This browser can't record. Record yourself with Voice Memos (iPhone) or Sound Recorder (Windows) while you do this part.</p>`}
          ${SR ? `<label class="opt small"><input type="checkbox" id="tr" ${s.wantTranscript ? "checked" : ""}> Also write a transcript as I speak (works best in Chrome on a PC)</label>` : ""}
          <button class="btn saffron big-btn" id="go">Start the interview</button>
          <button class="linkbtn" id="skipInt">Skip to the 2-minute talk</button>
        </div>`;
      const tr = el.querySelector("#tr"); if (tr) tr.addEventListener("change", () => { s.wantTranscript = tr.checked; save(); });
      el.querySelector("#go").addEventListener("click", async () => { s.step = "interview"; s.qi = 0; save(); await startRec("interview"); speakRender(); askQ(); });
      el.querySelector("#skipInt").addEventListener("click", () => { s.step = "think"; save(); speakRender(); });
    } else if (s.step === "interview") {
      const qi = s.qi || 0;
      el.innerHTML = `
        <div class="stack">
          ${progressBar(qi, S.interview.length)}
          ${recBadge()}
          <div class="card" style="min-height:170px"><div class="meta">Question ${qi + 1} of ${S.interview.length}</div>
            <div class="front" lang="es" style="font-size:1.6rem">${view.qText ? A.esc(S.interview[qi]) : "🔊"}</div>
            ${view.qText ? "" : `<button class="linkbtn" id="show">Show the question</button>`}</div>
          <div class="row center"><button class="btn ghost" id="rep">▶ Hear it again</button>
            <button class="btn saffron" id="nq">${qi < S.interview.length - 1 ? "Next question" : "Finish the interview"}</button></div>
          <p class="muted small" style="margin:0;text-align:center">Answer out loud, in full sentences if you can.</p>
        </div>`;
      const sh = el.querySelector("#show"); if (sh) sh.addEventListener("click", () => { view.qText = true; speakRender(); });
      el.querySelector("#rep").addEventListener("click", askQ);
      el.querySelector("#nq").addEventListener("click", async () => {
        view.qText = false;
        if (qi < S.interview.length - 1) { s.qi = qi + 1; save(); speakRender(); askQ(); }
        else { await stopRec(); s.step = "think"; save(); speakRender(); }
      });
    } else if (s.step === "think" || s.step === "talk") {
      const talking = s.step === "talk";
      el.innerHTML = `
        <div class="stack">
          ${clips.interview ? `<div class="panel row" style="justify-content:space-between"><span class="small"><b>Interview recorded.</b> Listen back later.</span></div>` : ""}
          <div class="panel stack" style="gap:6px">
            <div class="row" style="justify-content:space-between"><h2 lang="es">${A.esc(S.task)}</h2>${A.sayBtn(S.task)}</div>
            <span class="muted small">${A.esc(S.taskEn)}</span>
            <ul class="bul" lang="es">${S.bullets.map((b) => `<li>${A.esc(b)}</li>`).join("")}</ul>
          </div>
          <details class="panel" ${talking ? "" : "open"}><summary><b>Useful phrases</b></summary>
            <div class="phr">${S.phrases.map(([es, en]) => `<div><b lang="es">${A.esc(es)}</b><span class="muted small">${A.esc(en)}</span></div>`).join("")}</div></details>
          ${talking ? recBadge() : ""}
          <div class="timerbox"><span class="timer" id="clock">${talking ? "2:00" : "1:00"}</span><span class="muted small">${talking ? "Keep talking. Stop early if you run out." : "Think time: plan what you'll say. No notes!"}</span></div>
          ${talking ? `<button class="btn saffron big-btn" id="stop">■ Stop</button>` : `<button class="btn saffron big-btn" id="start">● Start talking (2 minutes)</button>`}
        </div>`;
      if (talking) {
        countdown(120, async () => { await stopRec(); s.step = "score"; save(); speakRender(); });
        el.querySelector("#stop").addEventListener("click", async () => { stopCountdown(); await stopRec(); s.step = "score"; save(); speakRender(); });
      } else {
        countdown(60, null);
        el.querySelector("#start").addEventListener("click", async () => { stopCountdown(); s.step = "talk"; save(); await startRec("task"); speakRender(); });
      }
    } else if (s.step === "score") {
      speakScore();
    }
  }
  function askQ() {
    const s = R.parts.speaking, S = T.speaking, qi = s.qi || 0;
    const src = S.interviewAudio && S.interviewAudio[qi];
    const pause = () => { if (rec4 && rec4.mr.state === "recording") rec4.mr.pause && rec4.mr.pause(); };
    const resume = () => { if (rec4 && rec4.mr.state === "paused") rec4.mr.resume(); };
    pause(); // don't record the question itself
    (src ? A.playClip(src).then((ok) => ok || A.speak(S.interview[qi])) : A.speak(S.interview[qi])).then(resume);
  }
  const recBadge = () => rec4 ? `<div class="recdot"><i></i> Recording</div>` : "";
  let cdT;
  function countdown(secs, done) {
    stopCountdown();
    const end = Date.now() + secs * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      const c = el.querySelector("#clock");
      if (!c) return stopCountdown();
      c.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (left <= 0) { stopCountdown(); if (done) done(); else c.textContent = "Ready?"; }
    };
    cdT = setInterval(tick, 250);
  }
  function stopCountdown() { clearInterval(cdT); }

  async function startRec(name) {
    const s = R.parts.speaking;
    if (!canRecord()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const r = { mr, chunks: [], stream, name, type: type || mr.mimeType || "audio/webm" };
      rec4 = r;
      mr.ondataavailable = (e) => { if (e.data && e.data.size) r.chunks.push(e.data); }; // the last chunk arrives after stop()
      mr.start(1000);
      if (SR && s.wantTranscript) startTranscript(name);
    } catch (e) {
      rec4 = null;
      A.toast("Microphone not available, so this won't be recorded", 3200);
    }
  }
  function stopRec() {
    return new Promise((resolve) => {
      stopTranscript();
      if (!rec4) return resolve();
      const r = rec4; rec4 = null;
      r.mr.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(r.chunks, { type: r.type.split(";")[0] });
        const ext = /mp4/.test(r.type) ? "m4a" : /ogg/.test(r.type) ? "ogg" : "webm";
        if (clips[r.name]) URL.revokeObjectURL(clips[r.name].url);
        clips[r.name] = { blob, url: URL.createObjectURL(blob), ext };
        resolve();
      };
      try { r.mr.state !== "inactive" ? r.mr.stop() : r.mr.onstop(); } catch (e) { resolve(); }
    });
  }
  let srObj = null;
  function startTranscript(name) {
    const s = R.parts.speaking;
    try {
      srObj = new SR();
      srObj.lang = "es-ES"; srObj.continuous = true; srObj.interimResults = false;
      srObj.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) {
          s.transcript = (s.transcript || "") + (s.transcript && !s.transcript.endsWith(" ") ? " " : "") + e.results[i][0].transcript.trim() + ".";
        }
        save();
      };
      srObj.onend = () => { if (srObj && rec4) try { srObj.start(); } catch (e) { /* ignore */ } };
      srObj.onerror = () => {};
      s.transcript = (s.transcript || "") + (s.transcript ? "\n" : "") + (name === "task" ? "[2-minute talk] " : "[Interview] ");
      srObj.start();
    } catch (e) { srObj = null; }
  }
  function stopTranscript() { if (srObj) { const o = srObj; srObj = null; try { o.stop(); } catch (e) { /* ignore */ } } }

  function speakScore() {
    const s = R.parts.speaking;
    const sc = s.scores;
    const mean = () => { const v = RUBRIC.map(([k]) => sc[k]).filter(Boolean); return v.length === RUBRIC.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
    const coarse = matchMedia("(pointer: coarse)").matches;
    el.innerHTML = `
      <div class="stack">
        ${["interview", "task"].filter((k) => clips[k]).map((k) => `<div class="panel stack" style="gap:6px"><b>${k === "task" ? "Your 2-minute talk" : "Your interview answers"}</b>
          <audio controls src="${clips[k].url}" style="width:100%"></audio>
          <button class="btn ghost" data-save="${k}">${coarse ? "Save or share the recording" : "Download the recording"}</button></div>`).join("")}
        ${!clips.interview && !clips.task && canRecord() ? `<p class="muted small" style="margin:0">Recordings only last until you leave this screen. ${s.mean ? "" : "If you recorded elsewhere, listen to that now."}</p>` : ""}
        <div class="panel stack">
          <b>Score yourself (1–5)</b>
          <span class="muted small">Listen back first. Be honest: the test only works if the scores are real. ${A.esc(T.speaking.target || "")}</span>
          ${RUBRIC.map(([k, name, lv]) => `<div class="rub"><div class="row" style="justify-content:space-between"><b>${name}</b><span class="muted small">${sc[k] ? A.esc(lv[sc[k] - 1]) : ""}</span></div>
            <div class="seg wide" role="group" aria-label="${name}">${[1, 2, 3, 4, 5].map((n) => `<button data-k="${k}" data-n="${n}" aria-pressed="${sc[k] === n}" title="${A.esc(lv[n - 1])}">${n}</button>`).join("")}</div></div>`).join("")}
          <div class="row" style="justify-content:space-between"><span>Speaking score</span><b class="big" style="font-size:1.6rem">${mean() ? mean().toFixed(1) : "–"}</b></div>
        </div>
        <details class="panel" ${s.transcript ? "open" : ""}><summary><b>Transcript (optional)</b></summary>
          <p class="muted small">Type or paste what you said (iPhone: use the keyboard's 🎤 while playing it back). Claude can then mark your grammar and give corrections.</p>
          <textarea class="field" id="trx" rows="6" lang="es" placeholder="Lo que dijiste…">${A.esc(s.transcript || "")}</textarea></details>
        <button class="btn saffron" id="fin" ${mean() ? "" : "disabled"}>Finish the speaking part</button>
        <button class="linkbtn" id="redo">Redo this part</button>
      </div>`;
    el.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { sc[b.dataset.k] = +b.dataset.n; save(); speakScore(); }));
    el.querySelectorAll("[data-save]").forEach((b) => b.addEventListener("click", () => saveClip(b.dataset.save)));
    el.querySelector("#trx").addEventListener("input", (e) => { s.transcript = e.target.value; save(); });
    el.querySelector("#redo").addEventListener("click", () => { R.parts.speaking = null; speakStart(); });
    el.querySelector("#fin").addEventListener("click", () => {
      s.mean = Math.round(mean() * 10) / 10;
      el.innerHTML = `<div class="stack"><div class="panel stack" style="text-align:center"><div class="big">${s.mean.toFixed(1)}</div>
        <p style="margin:0">Speaking score out of 5. ${A.esc(T.speaking.target || "")}</p></div>${partFooter("speaking")}</div>`;
      bindFooter();
    });
  }
  async function saveClip(k) {
    const c = clips[k];
    const name = `${T.id}-${k === "task" ? "talk" : "interview"}.${c.ext}`;
    const file = typeof File === "function" ? new File([c.blob], name, { type: c.blob.type }) : null;
    if (file && matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = c.url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  // ------------------------------------------------------------ results
  function renderResults() {
    A.setBar(`${T.title}: results`);
    const p = R.parts;
    const v = p.vocab && p.vocab.done ? vocabEstimate(p.vocab.scores) : null;
    const g = p.grammar && p.grammar.done ? Math.round((p.grammar.right / p.grammar.total) * 100) : "";
    const l = p.listening && p.listening.done && !p.listening.read ? Math.round((p.listening.right / p.listening.total) * 100) : "";
    const sp = p.speaking && p.speaking.done ? p.speaking.mean.toFixed(1) : "";
    const notes = [v ? `vocab bands ${p.vocab.scores.map((x) => `${x[0]}/${x[1]}`).join(" ")}` : "", "taken in the hub"].filter(Boolean).join("; ");
    const row = [T.date, T.kind, v ? Math.round(v.est) : "", v ? Math.round(v.lo) : "", v ? Math.round(v.hi) : "", g, l, sp, "", `"${notes}"`].join(",");
    el.innerHTML = `
      <div class="stack">
        <div class="scoregrid">
          ${tile("Vocabulary", v ? `~${Math.round(v.est)}` : "–", v ? `words (CI ${Math.round(v.lo)}–${Math.round(v.hi)})` : "not done")}
          ${tile("Grammar", g !== "" ? g + "%" : "–", p.grammar && p.grammar.done ? `${p.grammar.right} of ${p.grammar.total}` : "not done")}
          ${tile("Listening", l !== "" ? l + "%" : "–", p.listening && p.listening.done ? `${p.listening.right} of ${p.listening.total}${p.listening.read ? " (read, not counted)" : ""}` : "not done")}
          ${tile("Speaking", sp || "–", sp ? "out of 5" : "not done")}
        </div>
        <div class="panel stack" style="gap:8px">
          <b>Log it</b>
          <span class="muted small">Easiest: copy the report and paste it to Claude Code in the learn_spanish folder. Claude will log the row, mark your speaking transcript and suggest what to work on.</span>
          <button class="btn saffron" id="cpRep">Copy the report for Claude</button>
          <span class="muted small">Or add this row to progress/scores.csv yourself:</span>
          <code class="csv">${A.esc(row)}</code>
          <button class="btn ghost" id="cpRow">Copy the row</button>
        </div>
        <div class="row center"><button class="btn ghost" id="toOv">Back to the test</button></div>
      </div>`;
    el.querySelector("#cpRow").addEventListener("click", () => copy(row));
    el.querySelector("#cpRep").addEventListener("click", () => copy(report(row, v)));
    el.querySelector("#toOv").addEventListener("click", renderOverview);
  }
  const tile = (name, big, small) => `<div class="panel stile"><span class="muted small">${name}</span><b>${big}</b><span class="muted small">${small}</span></div>`;
  function report(row, v) {
    const p = R.parts, out = [`Spanish test results: ${T.title} (${T.id}), taken in the hub on ${A.isoDay()}.`];
    if (v) {
      out.push(`\nVOCABULARY: ${p.vocab.scores.map((x, i) => `band ${T.vocab.bands[i].lo}-${T.vocab.bands[i].hi} ${x[0]}/${x[1]}`).join(", ")} -> ~${Math.round(v.est)} words (95% CI ${Math.round(v.lo)}-${Math.round(v.hi)}).`);
      if (!p.vocab.logged) {
        const items = vocabItems();
        const miss = items.filter((it, i) => !p.vocab.right[i]).map((it) => { const i = items.indexOf(it); return `${it.es} (${p.vocab.answers[i] ? `wrote "${p.vocab.answers[i]}"` : "blank"})`; });
        if (miss.length) out.push(`Missed: ${miss.join("; ")}`);
      }
    }
    if (p.grammar && p.grammar.done) {
      const items = gItems();
      out.push(`\nGRAMMAR: ${p.grammar.right}/${p.grammar.total}.`);
      p.grammar.wrong.forEach((k) => out.push(`- Q${k + 1} ${items[k].q}${items[k].hint ? ` (${items[k].hint})` : ""}: wrote "${p.grammar.answers[k] || ""}", answer "${items[k].answers[0]}"`));
    }
    if (p.listening && p.listening.done) {
      out.push(`\nLISTENING: ${p.listening.right}/${p.listening.total}${p.listening.read ? " (text was read, not a real listening score)" : ""}.`);
      T.listening.passages.forEach((ps, i) => ps.questions.forEach((q, j) => { if (p.listening.answers[i][j] !== q.answer) out.push(`- ${ps.title}: ${q.q} chose "${q.options[p.listening.answers[i][j]]}", answer "${q.options[q.answer]}"`); }));
    }
    if (p.speaking && p.speaking.done) {
      const sc = p.speaking.scores;
      out.push(`\nSPEAKING (self-scored): ${RUBRIC.map(([k, n]) => `${n} ${sc[k]}`).join(", ")} -> mean ${p.speaking.mean.toFixed(1)}. Task: ${T.speaking.task}`);
      if (p.speaking.transcript) out.push(`Transcript:\n${p.speaking.transcript}`);
    }
    out.push(`\nscores.csv row: ${row}`);
    out.push(`\nPlease log this in progress/scores.csv, score my speaking transcript with tests/speaking_rubric.md (give my 5 most important corrections), and suggest adjustments using tests/test_plan.md.`);
    return out.join("\n");
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); A.toast("Copied"); }
    catch (e) {
      const t = document.createElement("textarea");
      t.value = text; t.className = "field"; t.rows = 8;
      el.appendChild(t); t.focus(); t.select();
      A.toast("Select all and copy the text below", 2600);
    }
  }

  A.views.prueba = {
    mount(target) {
      el = target; view = {};
      const want = (location.hash.split("/")[1] || "");
      const t = want && A.D.tests.find((x) => x.id === want);
      if (t) openTest(t.id); else renderList();
    },
    unmount() { stopCountdown(); stopTranscript(); if (rec4) stopRec(); },
  };
})();
