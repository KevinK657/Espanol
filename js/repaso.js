/* Repaso: spaced-repetition review (SM-2 style).
   Card keys: "w<rank>" Spanish→English, "p<rank>" English→Spanish (unlocks once the word's
   recognition interval reaches 4 days), "v|<verb>|<tense>|<person>" verb forms missed in Verbos.
   State per card: [dueDay, intervalDays, ease%, reps, lapses]. */
(function () {
  "use strict";
  const A = window.App;
  const POS = { n: "noun", v: "verb", adj: "adjective", adv: "adverb", prep: "preposition", conj: "conjunction", pron: "pronoun", det: "determiner", num: "number", interj: "expression", art: "article" };

  function cardInfo(key) {
    if (key[0] === "v") {
      const [, verb, tense, i] = key.split("|");
      const v = A.D.verbs[verb];
      if (!v) return null;
      return { kind: "verb", front: verb, meta: `${A.D.persons[i]} · ${A.D.tenses[tense].es}`, back: v.forms[tense][i], hint: v.en, say: v.forms[tense][i] };
    }
    const w = A.byRank.get(+key.slice(1));
    if (!w) return null;
    const es = A.withArticle(w);
    const pos = POS[w[2]] || w[2];
    const g = w[2] === "n" && w[3] ? (w[3] === "f" ? " (fem.)" : w[3] === "m" ? " (masc.)" : "") : "";
    if (key[0] === "w") return { kind: "rec", front: es, meta: pos + g, back: w[1], say: es };
    return { kind: "prod", front: w[1], meta: `${pos} · say it in Spanish`, back: es, say: es };
  }

  // flag a missed item from a game: make it due today (or introduce it)
  A.srsFlag = (key) => {
    let k = key;
    if (key.startsWith("es:")) { const w = A.byEs.get(key.slice(3)); if (!w) return; k = "w" + w[6]; }
    if (!k.startsWith("w") && !k.startsWith("v|")) return;
    const s = A.S.srs[k];
    const t = A.today();
    if (s) { s[0] = Math.min(s[0], t); } else { A.S.srs[k] = [t, 0, 250, 0, 0]; }
    A.save("srs");
  };

  function newCandidates() {
    const out = [];
    for (const w of A.words()) {
      if (!A.S.srs["w" + w[6]]) out.push("w" + w[6]);
    }
    out.sort((a, b) => +a.slice(1) - +b.slice(1));
    return out;
  }
  function unlockProduction() {
    const t = A.today();
    for (const [k, s] of Object.entries(A.S.srs)) {
      if (k[0] === "w" && s[1] >= 4 && !A.S.srs["p" + k.slice(1)]) A.S.srs["p" + k.slice(1)] = [t, 0, 250, 0, 0];
    }
  }

  function nextState(s, grade) {
    const t = A.today();
    let [, ivl, ease, reps, lapses] = s;
    if (grade === 0) { reps = 0; lapses++; ivl = 0; ease = Math.max(130, ease - 20); }
    else if (grade === 1) { ivl = Math.max(1, Math.round((ivl || 1) * 1.2)); ease = Math.max(130, ease - 15); reps++; }
    else if (grade === 2) { ivl = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(ivl * ease / 100); reps++; }
    else { ivl = reps === 0 ? 4 : Math.round(Math.max(ivl, 1) * ease / 100 * 1.3); ease += 15; reps++; }
    if (ivl > 4) ivl = Math.round(ivl * (0.95 + Math.random() * 0.1));
    return [t + ivl, ivl, ease, reps, lapses];
  }
  const label = (d) => (d === 0 ? "now" : d === 1 ? "1 day" : d < 31 ? `${d} days` : d < 365 ? `${Math.round(d / 30)} mo` : `${(d / 365).toFixed(1)} yr`);

  let queue = [], doneCount = 0, totalCount = 0, el, showing = false, cur = null;

  function buildQueue(extraNew = 0) {
    unlockProduction();
    const t = A.today();
    const due = Object.entries(A.S.srs).filter(([k, s]) => s[0] <= t && cardInfo(k)).sort((a, b) => a[1][0] - b[1][0]).map(([k]) => k);
    const day = A.S.stats.days[A.isoDay()] || {};
    const left = Math.max(0, A.S.settings.newPerDay - (day.newc || 0)) + extraNew;
    const fresh = newCandidates().slice(0, left);
    // interleave: one new card after every 3 reviews
    const q = [];
    let i = 0, j = 0;
    while (i < due.length || j < fresh.length) {
      for (let r = 0; r < 3 && i < due.length; r++) q.push(due[i++]);
      if (j < fresh.length) q.push(fresh[j++]);
    }
    queue = q;
    totalCount = q.length; doneCount = 0;
  }

  function counts() {
    const t = A.today();
    let due = 0, learned = 0, mature = 0;
    for (const [k, s] of Object.entries(A.S.srs)) {
      if (s[0] <= t) due++;
      if (k[0] === "w" && s[3] > 0) { learned++; if (s[1] >= 21) mature++; }
    }
    const day = A.S.stats.days[A.isoDay()] || {};
    const newLeft = Math.min(Math.max(0, A.S.settings.newPerDay - (day.newc || 0)), newCandidates().length);
    return { due, learned, mature, newLeft };
  }
  A.repasoCounts = counts;

  function render() {
    if (!queue.length) return renderDone();
    cur = queue[0];
    const info = cardInfo(cur);
    if (!info) { queue.shift(); return render(); }
    const isNew = !A.S.srs[cur];
    showing = false;
    el.innerHTML = `
      <div class="stack">
        <div class="progress" aria-hidden="true"><i style="width:${totalCount ? (doneCount / totalCount) * 100 : 0}%"></i></div>
        <div class="row" style="justify-content:space-between">
          <span class="chip ${isNew ? "saffron" : ""}">${isNew ? "New word" : info.kind === "verb" ? "Verb form" : info.kind === "prod" ? "English → Spanish" : "Review"}</span>
          <span class="muted small">${queue.length} left</span>
        </div>
        <div class="card" id="card">
          <div class="stack" style="gap:8px">
            <div class="front">${A.esc(info.front)}</div>
            <div class="meta">${A.esc(info.meta)}</div>
            ${info.kind === "rec" ? `<div>${A.sayBtn(info.say)}</div>` : ""}
            <div class="back" id="back" hidden>${A.esc(info.back)}${info.hint ? `<div class="meta">${A.esc(info.hint)}</div>` : ""}</div>
            <div id="backSay" hidden>${info.kind !== "rec" ? A.sayBtn(info.say) : ""}</div>
          </div>
        </div>
        <button class="btn" id="reveal">Show answer</button>
        <div class="grades" id="grades" hidden></div>
        <p class="muted small" style="margin:0">Say your answer out loud before you reveal it.</p>
      </div>`;
    if (info.kind === "rec" && A.S.settings.autoSpeak) A.speak(info.say);
    el.querySelector("#reveal").addEventListener("click", reveal);
  }
  function reveal() {
    if (showing) return;
    showing = true;
    const info = cardInfo(cur);
    el.querySelector("#back").hidden = false;
    el.querySelector("#backSay").hidden = false;
    el.querySelector("#reveal").hidden = true;
    if (info.kind !== "rec" && A.S.settings.autoSpeak) A.speak(info.say);
    const s = A.S.srs[cur] || [A.today(), 0, 250, 0, 0];
    const g = el.querySelector("#grades");
    const names = [["Again", "g-again"], ["Hard", "g-hard"], ["Good", "g-good"], ["Easy", "g-easy"]];
    g.innerHTML = names.map(([n, c], i) => `<button class="${c}" data-g="${i}">${n}<small>${label(nextState(s, i)[1])}</small></button>`).join("");
    g.hidden = false;
    g.addEventListener("click", (e) => {
      const b = e.target.closest("[data-g]");
      if (b) grade(+b.dataset.g);
    });
  }
  function grade(gr) {
    const wasNew = !A.S.srs[cur];
    const s = A.S.srs[cur] || [A.today(), 0, 250, 0, 0];
    A.S.srs[cur] = nextState(s, gr);
    if (wasNew) A.activity("newc");
    A.activity("rev");
    queue.shift();
    doneCount++;
    if (gr === 0) { queue.splice(Math.min(3, queue.length), 0, cur); totalCount++; }
    A.save("srs");
    A.save("state");
    render();
  }
  function renderDone() {
    const c = counts();
    el.innerHTML = `
      <div class="stack">
        <div class="panel stack" style="text-align:center">
          <div class="big">¡Hecho!</div>
          <p style="margin:0">You're finished with Repaso for today.</p>
          <div class="row center">
            <span class="chip">${c.learned} words learned</span>
            <span class="chip saffron">${c.mature} well known (21+ days)</span>
          </div>
        </div>
        ${newCandidates().length ? `<button class="btn ghost" id="more">Learn 5 more new words</button>` : `<p class="note">You've started every word in Phase ${A.S.settings.phase}. Change the phase in Settings when you move on.</p>`}
        <button class="btn" id="home">Back to games</button>
      </div>`;
    const m = el.querySelector("#more");
    if (m) m.addEventListener("click", () => { buildQueue(5); render(); });
    el.querySelector("#home").addEventListener("click", () => A.go("home"));
  }

  A.views.repaso = {
    mount(target) {
      el = target;
      A.setBar("Repaso");
      buildQueue();
      render();
    },
  };
})();
