/* Home screen and settings, then start the app. */
(function () {
  "use strict";
  const A = window.App;
  const PHASE_DATES = { 1: "Dec 2026 – Mar 2027", 2: "Apr – Jul 2027", 3: "Aug – Nov 2027", 4: "Dec 2027 – Mar 2028", 5: "Apr – Jul 2028", 6: "Aug – Nov 2028" };

  A.views.home = {
    mount(el) {
      const c = A.repasoCounts();
      const wk = A.thisWeek();
      const ph = A.S.settings.phase;
      const date = new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
      const streak = A.streak();
      const repasoLeft = c.due + c.newLeft;
      const gDone = A.gruposDoneToday(), xDone = A.xwDoneToday();
      const vBest = Math.max(0, ...Object.entries(A.S.stats.best).filter(([k]) => k.startsWith("verbos:")).map(([, v]) => v));
      const sdk = A.S.stats.sudoku.cur;
      // The test to show: the earliest one not finished yet, otherwise the newest.
      const ts = (A.D.tests || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
      const test = ts.find((t) => { const s = A.testStatus(t); return s.done < s.total; }) || ts[ts.length - 1];
      const tst = test && A.testStatus(test);
      const testDone = tst && tst.done === tst.total;
      el.innerHTML = `
        <section class="hero" aria-label="Today">
          <div class="pattern" aria-hidden="true"></div>
          <div class="inner">
            <div class="hello">¡Hola!</div>
            <div class="sub">${A.esc(date)}</div>
            <div class="stats">
              <span class="chip">Streak: ${streak} ${streak === 1 ? "day" : "days"}</span>
              <span class="chip">Phase ${ph}</span>
              <span class="chip">This month: ${A.monthMinutes()} min</span>
            </div>
          </div>
        </section>
        <div class="week">
          ${wk.before
            ? `<span class="eyebrow">The plan starts on Monday 30/11/2026</span><strong>Week 1: ${A.esc(A.WEEKS[0][2])}</strong><span class="muted small">Take the placement test first (tests/2026-12_placement.md).</span>`
            : `<span class="eyebrow">Week ${wk.n} · Phase ${wk.phase}</span><strong>${A.esc(wk.grammar)}</strong><span class="muted small">Vocabulary: ${A.esc(wk.vocab)}</span>`}
        </div>
        <div class="games">
          <button class="game wide ${repasoLeft ? "" : "done"}" data-go="repaso">
            <span><span class="name">Repaso</span><br><span class="what">Daily review: ${c.learned} words learned so far</span></span>
            <span class="status">${repasoLeft ? `${repasoLeft} cards` : "Done ✓"}</span>
          </button>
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
          ${test ? `<button class="game wide ${testDone ? "done" : ""}" data-go="prueba/${test.id}">
            <span><span class="name">Test</span><br><span class="what">${A.esc(test.title)} · vocabulary, grammar, listening, speaking</span></span>
            <span class="status">${testDone ? "Done ✓" : tst.done ? `${tst.done} of ${tst.total} parts` : "Start"}</span>
          </button>` : ""}
        </div>
        <div class="foot">
          <span>Phase ${ph} · ${PHASE_DATES[ph] || ""} · ${syncText()}</span>
          <button class="linkbtn" data-go="ajustes">Settings</button>
        </div>`;
      el.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => A.go(b.dataset.go)));
    },
  };
  function syncText() {
    const s = A.sync.status;
    return "Progress saved on this device";
  }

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
