/* Verbos: 60-second conjugation rush. Missed forms become Repaso cards. */
(function () {
  "use strict";
  const A = window.App;
  const ROUND = 60;
  let el, cfg, round, timerId, locked;

  function unlocked() { return Object.entries(A.D.tenses).filter(([, t]) => t.phase <= A.S.settings.phase).map(([k]) => k); }
  function config() {
    const s = A.S.settings;
    const un = unlocked();
    let tenses = (s.verbTenses || []).filter((t) => un.includes(t));
    if (!tenses.length) tenses = [un.includes("preterito") ? "preterito" : "presente"];
    return { tenses, mode: s.verbMode || "choose", irr: !!s.verbIrr };
  }
  function pool() {
    return Object.entries(A.D.verbs).filter(([, v]) => v.phase <= A.S.settings.phase && (!cfg.irr || v.irr));
  }
  function question() {
    const verbs = pool();
    for (let tries = 0; tries < 50; tries++) {
      const [verb, v] = verbs[Math.floor(Math.random() * verbs.length)];
      const tense = cfg.tenses[Math.floor(Math.random() * cfg.tenses.length)];
      const forms = v.forms[tense];
      if (!forms) continue;
      const i = Math.floor(Math.random() * 6);
      if (!forms[i]) continue; // imperative has no yo form
      const answer = forms[i];
      if (round && round.last === `${verb}${tense}${i}`) continue;
      const opts = new Set([answer]);
      const others = [...forms.filter((f) => f && f !== answer)];
      for (const t of Object.keys(v.forms)) if (t !== tense && v.forms[t][i]) others.push(v.forms[t][i]);
      A.shuffle(others);
      for (const o of others) { if (opts.size >= 4) break; opts.add(o); }
      return { verb, en: v.en, tense, i, answer, opts: A.shuffle([...opts]) };
    }
    return null;
  }

  function renderSetup() {
    const un = unlocked();
    const mostMissed = Object.entries(A.S.stats.mistakes).filter(([k]) => k.startsWith("v|")).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const bestKey = key();
    el.innerHTML = `
      <div class="stack">
        <div class="panel stack">
          <h2>Tenses</h2>
          <div class="chips">${Object.entries(A.D.tenses).map(([k, t]) =>
            `<button data-t="${k}" aria-pressed="${cfg.tenses.includes(k)}" ${un.includes(k) ? "" : "disabled"} title="${A.esc(t.en)}">${A.esc(t.es)}${un.includes(k) ? "" : ` · phase ${t.phase}`}</button>`).join("")}</div>
          <div class="row" style="justify-content:space-between">
            <div class="seg" role="group" aria-label="Answer mode">
              <button data-mode="choose" aria-pressed="${cfg.mode === "choose"}">Choose</button>
              <button data-mode="type" aria-pressed="${cfg.mode === "type"}">Type</button>
            </div>
            <label class="opt small"><input type="checkbox" id="irr" ${cfg.irr ? "checked" : ""}> Irregular only</label>
          </div>
        </div>
        <button class="btn saffron" id="go" style="min-height:56px;font-size:1.1rem">Start · ${ROUND} seconds</button>
        <p class="muted small" style="margin:0">Best score for this setup: <b>${A.S.stats.best[bestKey] || 0}</b> · ${pool().length} verbs in phase ${A.S.settings.phase}</p>
        ${mostMissed.length ? `<div class="panel stack"><h2>Your most-missed forms</h2>${mostMissed.map(([k, n]) => {
          const [, verb, tense, i] = k.split("|");
          const f = A.D.verbs[verb] && A.D.verbs[verb].forms[tense][i];
          return f ? `<div class="row" style="justify-content:space-between"><span><b>${A.esc(f)}</b> <span class="muted small">${A.esc(verb)} · ${A.esc(A.D.persons[i])} · ${A.esc(A.D.tenses[tense].es)}</span></span><span class="row">${A.sayBtn(f)}<span class="chip">×${n}</span></span></div>` : "";
        }).join("")}</div>` : ""}
      </div>`;
    el.querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => {
      const t = b.dataset.t;
      const s = new Set(cfg.tenses);
      s.has(t) ? s.delete(t) : s.add(t);
      if (!s.size) return;
      A.S.settings.verbTenses = [...s]; A.save("state"); cfg = config(); renderSetup();
    }));
    el.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => { A.S.settings.verbMode = b.dataset.mode; A.save("state"); cfg = config(); renderSetup(); }));
    el.querySelector("#irr").addEventListener("change", (e) => { A.S.settings.verbIrr = e.target.checked; A.save("state"); cfg = config(); renderSetup(); });
    el.querySelector("#go").addEventListener("click", startRound);
  }
  const key = () => `verbos:${[...cfg.tenses].sort().join("+")}:${cfg.mode}${cfg.irr ? ":irr" : ""}`;

  function startRound() {
    round = { score: 0, wrong: [], left: ROUND, q: null, last: null };
    next();
    timerId = setInterval(() => {
      round.left--;
      const t = el.querySelector("#timer");
      if (t) t.textContent = round.left;
      if (round.left <= 0) endRound();
    }, 1000);
  }
  function next() {
    round.q = question();
    if (!round.q) { A.toast("No verbs for this setup"); return endRound(); }
    round.last = `${round.q.verb}${round.q.tense}${round.q.i}`;
    locked = false;
    renderQ();
  }
  function renderQ() {
    const q = round.q;
    A.setBar("Verbos", `<span class="timer" id="timer" aria-live="off">${round.left}</span>`);
    el.innerHTML = `
      <div class="stack">
        <div class="row" style="justify-content:space-between"><span class="chip">Points: ${round.score}</span><span class="chip saffron">${A.esc(A.D.tenses[q.tense].es)}</span></div>
        <div class="panel prompt">
          <div class="verb">${A.esc(q.verb)}</div>
          <div class="muted">${A.esc(q.en)}</div>
          <div class="who">${A.esc(A.D.persons[q.i])}</div>
        </div>
        ${cfg.mode === "choose"
          ? `<div class="choices">${q.opts.map((o) => `<button data-o="${A.esc(o)}">${A.esc(o)}</button>`).join("")}</div>`
          : `<input class="field" id="vin" autocomplete="off" autocapitalize="off" spellcheck="false" lang="es" enterkeyhint="go" placeholder="Type the form">
             ${A.accentRow("vin")}
             <button class="btn" id="vok">Check</button>`}
        <div id="fb" class="small" style="min-height:1.5em"></div>
      </div>`;
    if (cfg.mode === "choose") {
      el.querySelectorAll("[data-o]").forEach((b) => b.addEventListener("click", () => answer(b.dataset.o, b)));
    } else {
      const inp = el.querySelector("#vin");
      inp.focus();
      const go = () => answer(inp.value, inp);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
      el.querySelector("#vok").addEventListener("click", go);
    }
  }
  function answer(given, node) {
    if (locked || !round || round.left <= 0) return;
    locked = true;
    const q = round.q;
    const res = A.check(given, q.answer);
    const ok = A.accepted(res);
    const fb = el.querySelector("#fb");
    if (ok) {
      round.score++;
      node.classList.add("ok");
      if (res === "accent") fb.innerHTML = `Watch the accent: <b>${A.esc(q.answer)}</b>`;
      A.activity(null);
      setTimeout(next, res === "accent" ? 1100 : 350);
    } else {
      node.classList.add("bad");
      const right = el.querySelector(`[data-o="${CSS.escape(q.answer)}"]`);
      if (right) right.classList.add("ok");
      fb.innerHTML = `Answer: <b>${A.esc(q.answer)}</b>`;
      round.wrong.push(q);
      A.mistake(`v|${q.verb}|${q.tense}|${q.i}`);
      A.speak(q.answer);
      setTimeout(next, 1500);
    }
  }
  function endRound() {
    clearInterval(timerId);
    const k = key();
    const best = A.S.stats.best[k] || 0;
    const record = round.score > best;
    if (record) A.S.stats.best[k] = round.score;
    A.activity("games");
    A.save("state");
    A.setBar("Verbos");
    const r = round;
    round = null;
    el.innerHTML = `
      <div class="stack">
        <div class="panel stack" style="text-align:center">
          <div class="big">${r.score}</div>
          <p style="margin:0">${record ? "¡Nuevo récord!" : `Best: ${best}`}</p>
        </div>
        ${r.wrong.length ? `<div class="panel stack"><h2>To review (added to Repaso)</h2>${r.wrong.map((q) =>
          `<div class="row" style="justify-content:space-between"><span><b>${A.esc(q.answer)}</b> <span class="muted small">${A.esc(q.verb)} · ${A.esc(A.D.persons[q.i])}</span></span>${A.sayBtn(q.answer)}</div>`).join("")}</div>` : ""}
        <div class="row center"><button class="btn saffron" id="again">Play again</button><button class="btn ghost" id="setup">Change tenses</button></div>
      </div>`;
    el.querySelector("#again").addEventListener("click", startRound);
    el.querySelector("#setup").addEventListener("click", renderSetup);
  }

  A.views.verbos = {
    mount(target) { el = target; A.setBar("Verbos"); cfg = config(); round = null; renderSetup(); },
    unmount() { clearInterval(timerId); round = null; },
  };
})();
