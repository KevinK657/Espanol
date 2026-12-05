/* Home screen and settings, then start the app. */
(function () {
  "use strict";
  const A = window.App;
  const PHASE_DATES = { 1: "Dec 2026 – Mar 2027", 2: "Apr – Jul 2027", 3: "Aug – Nov 2027", 4: "Dec 2027 – Mar 2028", 5: "Apr – Jul 2028", 6: "Aug – Nov 2028" };

  // ------------------------------------------------------------ level estimate
  // Scale positions; vocabulary thresholds follow the targets in curriculum/00_overview.md,
  // speaking uses tests/speaking_rubric.md (1 = pre-A1, 2 = A1, 3 = A2, 4 = B1, 5 = B2).
  const LEVELS = ["Pre-A1", "A1", "A1+", "A2-", "A2", "A2+", "B1-", "B1", "B1+", "B2-", "B2"];
  const VOCAB_AT = [150, 350, 500, 800, 1200, 1600, 2000, 2400, 2800, 3200];
  const GOAL = 8; // B1+ by 30/11/2028
  const levelName = (i) => (i < 1 ? "Just starting" : i < 4 ? "Beginner" : i < 7 ? "Elementary" : i < 10 ? "Intermediate" : "Upper intermediate");
  const vocabIdx = (est) => VOCAB_AT.filter((t) => est >= t).length;
  const speakIdx = (m) => Math.floor(m < 2 ? m - 1 : m < 3 ? 1 + (m - 2) * 3 : m < 4 ? 4 + (m - 3) * 3 : 7 + (m - 4) * 3);
  function levelInfo() {
    const r = A.latestResults();
    const parts = [];
    let idx = null;
    if (r.vocab) { const v = vocabIdx(r.vocab.est); parts.push(`~${Math.round(r.vocab.est)} words (${LEVELS[v]})`); idx = v; }
    if (r.speaking) { const sp = speakIdx(r.speaking.mean); parts.push(`speaking ${r.speaking.mean.toFixed(1)}/5 (${LEVELS[sp]})`); idx = idx === null ? sp : Math.min(idx, sp); }
    return { idx, parts, from: r.from };
  }

  // ------------------------------------------------------------ dashboard pieces
  function last30() {
    const days = [];
    const d = new Date();
    d.setDate(d.getDate() - 29);
    for (let i = 0; i < 30; i++) {
      const k = A.isoDay(d);
      const rec = A.S.stats.days[k];
      days.push({ k, d: new Date(d), min: rec ? Math.round((rec.sec || 0) / 60) : 0, active: !!(rec && (rec.rev || rec.games)) });
      d.setDate(d.getDate() + 1);
    }
    return days;
  }
  const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
  const dayLabel = (dt) => dt.toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short" });

  function chart(days) {
    const max = Math.max(...days.map((x) => x.min));
    if (!max) return `<p class="muted small" style="margin:0">No time logged yet. Time counts while you use the review, games and tests.</p>`;
    const W = 300, H = 64, n = days.length, gap = 2, bw = (W - gap * (n - 1)) / n, top = Math.ceil(max / 5) * 5 || 5;
    const bars = days.map((x, i) => {
      const h = x.min ? Math.max(3, (x.min / top) * H) : 0, xx = i * (bw + gap), y = H - h, r = Math.min(4, bw / 2, h);
      const path = h ? `M${xx},${H}V${y + r}Q${xx},${y} ${xx + r},${y}H${xx + bw - r}Q${xx + bw},${y} ${xx + bw},${y + r}V${H}Z` : "";
      return `<g data-i="${i}"><rect class="hit" x="${xx - gap / 2}" y="0" width="${bw + gap}" height="${H}"></rect>${path ? `<path class="bar" d="${path}"></path>` : ""}<title>${dayLabel(x.d)}: ${fmtMin(x.min)}</title></g>`;
    }).join("");
    return `<div class="chart">
      <div class="readout small" id="readout" aria-live="polite">Minutes per day · tap a day</div>
      <svg viewBox="0 0 ${W} ${H + 1}" preserveAspectRatio="none" role="img" aria-label="Minutes in the hub per day over the last 30 days, most ${max} minutes">
        <line class="grid" x1="0" x2="${W}" y1="0.5" y2="0.5"></line>${bars}<line class="base" x1="0" x2="${W}" y1="${H + 0.5}" y2="${H + 0.5}"></line></svg>
      <div class="axis small"><span>${dayLabel(days[0].d)}</span><span>top line = ${top} min</span><span>today</span></div></div>`;
  }
  function bindChart(el, days) {
    const svg = el.querySelector(".chart svg");
    if (!svg) return;
    const out = el.querySelector("#readout");
    const show = (g) => {
      svg.querySelectorAll("g.on").forEach((x) => x.classList.remove("on"));
      if (!g) { out.textContent = "Minutes per day · tap a day"; return; }
      g.classList.add("on");
      const x = days[+g.dataset.i];
      out.innerHTML = `<b>${dayLabel(x.d)}</b>: ${fmtMin(x.min)}`;
    };
    svg.addEventListener("pointerover", (e) => show(e.target.closest("g[data-i]")));
    svg.addEventListener("pointerdown", (e) => show(e.target.closest("g[data-i]")));
    svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") show(null); });
  }

  function wordOfDay() {
    const list = A.D.wotd || [];
    if (!list.length) return null;
    const md = A.isoDay().slice(5);
    const dated = list.find((w) => w.date === md);
    if (dated) return dated;
    const pool = list.filter((w) => !w.date);
    return pool[A.today() % pool.length];
  }

  // ------------------------------------------------------------ home
  A.views.home = {
    mount(el) {
      const c = A.repasoCounts();
      const wk = A.thisWeek();
      const ph = A.S.settings.phase;
      const date = new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
      const streak = A.streak();
      const repasoLeft = c.due + c.newLeft;
      const gDone = A.gruposDoneToday(), xDone = A.xwDoneToday();
      const ts = (A.D.tests || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
      const test = ts.find((t) => { const s = A.testStatus(t); return s.done < s.total; }) || ts[ts.length - 1];
      const tst = test && A.testStatus(test);
      const testDone = tst && tst.done === tst.total;
      const lv = levelInfo();
      const days = last30();
      const mins = days.reduce((a, x) => a + x.min, 0);
      const active = days.filter((x) => x.active).length;
      const phaseWords = A.words().length;
      const w = wordOfDay();
      el.innerHTML = `
        <header class="top">
          <div><div class="hello">¡Hola!</div><div class="muted small">${A.esc(date)}</div></div>
          <button class="iconbtn" data-go="ajustes" aria-label="Settings">⚙&#xFE0E;</button>
        </header>

        <section class="dash" aria-label="Your progress">
          <div class="pattern" aria-hidden="true"></div>
          <div class="inner">
            <span class="eyebrow">Your level</span>
            ${lv.idx === null
              ? `<div class="lvl"><b>?</b><span>Take the placement test to see your level</span></div>`
              : `<div class="lvl"><b>${LEVELS[lv.idx]}</b><span>${levelName(lv.idx)}</span></div>`}
            <div class="track" aria-label="Level scale from pre-A1 to B2">
              ${LEVELS.map((L, i) => `<i class="${lv.idx !== null && i <= lv.idx ? "on" : ""} ${i === GOAL ? "goal" : ""}" title="${L}"></i>`).join("")}
            </div>
            <div class="trackl" aria-hidden="true"><span style="grid-column:2">A1</span><span style="grid-column:5">A2</span><span style="grid-column:8">B1</span><span style="grid-column:11">B2</span></div>
            <span class="from">Goal: B1+ by 30/11/2028 (outlined).${lv.parts.length ? ` From ${A.esc(lv.from)}: ${A.esc(lv.parts.join(" · "))}.` : ""}</span>
          </div>
        </section>

        <div class="kpis">
          <div class="kpi"><span class="muted small">Words learned</span><b>${c.learned}</b>
            <div class="mini"><i style="width:${Math.min(100, (c.learned / phaseWords) * 100).toFixed(1)}%"></i></div>
            <span class="muted small">of ${phaseWords} in Phase ${ph}${c.mature ? ` · ${c.mature} solid` : ""}</span></div>
          <div class="kpi"><span class="muted small">Last 30 days</span><b>${mins >= 60 ? `${Math.floor(mins / 60)}<small>h</small> ${mins % 60}<small>m</small>` : `${mins}<small>m</small>`}</b>
            <span class="muted small">on ${active} ${active === 1 ? "day" : "days"}</span></div>
          <div class="kpi"><span class="muted small">Streak</span><b>${streak}</b><span class="muted small">${streak === 1 ? "day" : "days"} in a row</span></div>
        </div>
        <div class="panel">${chart(days)}</div>

        <h2 class="sect">Today</h2>
        <div class="actions">
          <button class="action ${repasoLeft ? "" : "done"}" data-go="repaso">
            <span class="ico" aria-hidden="true">↻</span>
            <span><span class="name">Daily review</span><br><span class="what">${repasoLeft ? `${repasoLeft} cards waiting · about ${Math.max(1, Math.round(repasoLeft / 6))} min` : "All done for today"}</span></span>
            <span class="status">${repasoLeft ? "Start" : "✓"}</span></button>
          <button class="action" data-go="juegos">
            <span class="ico" aria-hidden="true">▦</span>
            <span><span class="name">Games</span><br><span class="what">Grupos${gDone ? " ✓" : ""} · Crucigrama${xDone ? " ✓" : ""} · Verbos · Sudoku</span></span>
            <span class="status">Play</span></button>
          ${test ? `<button class="action ${testDone ? "done" : ""}" data-go="prueba/${test.id}">
            <span class="ico" aria-hidden="true">✎</span>
            <span><span class="name">Test</span><br><span class="what">${A.esc(test.title)}${testDone ? "" : ` · take it ${test.date <= A.isoDay() ? "now" : "on " + test.date.split("-").reverse().join("/")}`}</span></span>
            <span class="status">${testDone ? "✓" : tst.done ? `${tst.done}/${tst.total}` : "Open"}</span></button>` : ""}
        </div>

        ${w ? `<section class="wotd" aria-label="Word of the day">
          <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="eyebrow">Palabra del día</span>${A.sayBtn(w.es)}</div>
          <div class="w" lang="es">${A.esc(w.es)}</div>
          <div class="en">${A.esc(w.en)}</div>
          <p class="ex"><span lang="es">${A.esc(w.ex)}</span><br><span class="muted">${A.esc(w.exEn)}</span></p>
          <p class="note2 small">${A.esc(w.note)}</p>
        </section>` : ""}

        <div class="week">
          ${wk.before
            ? `<span class="eyebrow">The plan starts on Monday 30/11/2026</span><strong>Week 1: ${A.esc(A.WEEKS[0][2])}</strong>`
            : `<span class="eyebrow">This week · Week ${wk.n} of Phase ${wk.phase}</span><strong>${A.esc(wk.grammar)}</strong><span class="muted small">Vocabulary: ${A.esc(wk.vocab)}</span>`}
        </div>
        <div class="foot">
          <span>Phase ${ph} · ${PHASE_DATES[ph] || ""} · progress saved on this device</span>
          <button class="linkbtn" data-go="ajustes">Settings</button>
        </div>`;
      el.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => A.go(b.dataset.go)));
      bindChart(el, days);
    },
  };

  // ------------------------------------------------------------ games menu
  A.views.juegos = {
    mount(el) {
      A.setBar("Games");
      const gDone = A.gruposDoneToday(), xDone = A.xwDoneToday();
      const vBest = Math.max(0, ...Object.entries(A.S.stats.best).filter(([k]) => k.startsWith("verbos:")).map(([, v]) => v));
      const sdk = A.S.stats.sudoku.cur;
      el.innerHTML = `
        <div class="games">
          <button class="game ${gDone ? "done" : ""}" data-go="grupos"><span class="corner" aria-hidden="true"></span>
            <span class="name">Grupos</span><span class="what">4 groups of 4 words</span>
            <span class="status">${gDone ? "Today's done ✓" : "Today's puzzle"}</span></button>
          <button class="game ${xDone ? "done" : ""}" data-go="crucigrama"><span class="corner" aria-hidden="true"></span>
            <span class="name">Crucigrama</span><span class="what">English clues, Spanish answers</span>
            <span class="status">${xDone ? "Today's done ✓" : "Today's puzzle"}</span></button>
          <button class="game" data-go="verbos">
            <span class="name">Verbos</span><span class="what">60-second conjugation rush</span>
            <span class="status">${vBest ? `Best: ${vBest}` : "Play"}</span></button>
          <button class="game" data-go="sudoku">
            <span class="name">Sudoku</span><span class="what">Spanish numbers: tap, type or say them</span>
            <span class="status">${sdk && !sdk.done ? "Continue" : "Play"}</span></button>
        </div>
        <p class="muted small">The games use the words and tenses up to Phase ${A.S.settings.phase}. Words you miss go into your daily review.</p>`;
      el.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => A.go(b.dataset.go)));
    },
  };
  ["grupos", "crucigrama", "verbos", "sudoku"].forEach((g) => { if (A.views[g]) A.views[g].parent = "juegos"; });

  A.views.ajustes = {
    mount(el) {
      A.setBar("Settings");
      const s = A.S.settings;
      const opt = (vals, cur, fmt = (v) => v) => vals.map((v) => `<option value="${v}" ${v == cur ? "selected" : ""}>${fmt(v)}</option>`).join("");
      el.innerHTML = `
        <div class="stack">
          <div class="panel stack">
            <label class="stack" style="gap:4px" for="phase"><b>Current phase</b>
              <select class="field" id="phase">${opt([1, 2, 3, 4, 5, 6], s.phase, (v) => `Phase ${v} · ${PHASE_DATES[v]}${v > A.maxPhase ? " (words not added yet)" : ""}`)}</select>
            </label>
            <span class="muted small">Sets which words, tenses and puzzles the games use.</span>
          </div>
          <div class="panel stack">
            <label class="stack" style="gap:4px" for="newPerDay"><b>New words per day in Repaso</b>
              <select class="field" id="newPerDay">${opt([5, 10, 15, 20], s.newPerDay)}</select></label>
            <label class="opt"><input type="checkbox" id="autoSpeak" ${s.autoSpeak ? "checked" : ""}> Read Spanish aloud automatically</label>
            <label class="opt"><input type="checkbox" id="strict" ${s.strictAccents ? "checked" : ""}> Count a missing accent as wrong (otherwise you just get a reminder)</label>
            <label class="stack" style="gap:4px" for="rate"><b>Speaking speed</b>
              <select class="field" id="rate">${opt([0.75, 0.85, 0.95, 1.05], s.rate, (v) => (v < 0.8 ? "Slow" : v < 0.9 ? "Relaxed" : v < 1 ? "Normal" : "Fast"))}</select></label>
            <div class="row"><button class="btn ghost" id="testVoice">Test the voice</button><span class="muted small" id="voiceInfo"></span></div>
          </div>
          <div class="panel stack">
            <b>Backup</b>
            <span class="muted small">Your progress is saved on this device only. Copy a backup now and then, and use it to move your progress to a new phone.</span>
            <div class="row"><button class="btn ghost" id="copy">Copy backup</button><button class="btn ghost" id="showImport">Restore a backup</button></div>
            <div id="importBox" hidden class="stack"><textarea class="field" id="importText" rows="4" placeholder="Paste a backup here"></textarea><button class="btn" id="doImport">Restore</button></div>
          </div>
        </div>`;
      const set = (k, v) => { s[k] = v; A.save("state"); };
      el.querySelector("#phase").addEventListener("change", (e) => set("phase", +e.target.value));
      el.querySelector("#newPerDay").addEventListener("change", (e) => set("newPerDay", +e.target.value));
      el.querySelector("#autoSpeak").addEventListener("change", (e) => set("autoSpeak", e.target.checked));
      el.querySelector("#strict").addEventListener("change", (e) => set("strictAccents", e.target.checked));
      el.querySelector("#rate").addEventListener("change", (e) => set("rate", +e.target.value));
      el.querySelector("#testVoice").addEventListener("click", async () => {
        const info = el.querySelector("#voiceInfo");
        info.textContent = "Playing…";
        const ok = await A.speak("Hola, ¿qué tal? Hoy vamos a practicar un poco de español.");
        info.textContent = !A.canSpeak() ? "Speech isn't available in this browser"
          : !ok ? "No sound. Turn off silent mode and turn the volume up, then try again."
          : A.hasSpanishVoice() ? "Spanish voice working" : "Played, but there's no Spanish voice on this device";
      });
      el.querySelector("#copy").addEventListener("click", async () => {
        const text = JSON.stringify({ settings: A.S.settings, stats: A.S.stats, srs: A.S.srs });
        try { await navigator.clipboard.writeText(text); A.toast("Backup copied"); }
        catch (e) { el.querySelector("#importBox").hidden = false; const t = el.querySelector("#importText"); t.value = text; t.select(); A.toast("Select all and copy the text"); }
      });
      el.querySelector("#showImport").addEventListener("click", () => { el.querySelector("#importBox").hidden = false; });
      el.querySelector("#doImport").addEventListener("click", () => {
        try {
          const d = JSON.parse(el.querySelector("#importText").value);
          if (!d.srs || !d.stats) throw new Error();
          Object.assign(A.S.settings, d.settings || {}); A.S.stats = Object.assign(A.S.stats, d.stats); A.S.srs = d.srs;
          A.save("both"); A.toast("Backup restored"); A.go("home");
        } catch (e) { A.toast("That doesn't look like a backup from this hub"); }
      });
    },
  };

  A.start();
})();
