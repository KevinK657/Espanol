/* Crucigrama: daily 7x7 criss-cross with English clues and Spanish answers (accents not needed, Ñ is its own letter). */
(function () {
  "use strict";
  const A = window.App;
  const N = 7;
  let el, list, idx, P, key, letters, cur, dir, entries, checked, revealed, done;

  function puzzles() {
    const xs = A.D.crosswords;
    let ph = A.S.settings.phase;
    while (ph > 1 && !xs[ph]) ph--;
    return { ph, list: xs[ph] || [] };
  }
  function load(i, ph) {
    idx = ((i % list.length) + list.length) % list.length;
    P = list[idx];
    key = `${ph}-${idx}`;
    entries = [...P.across.map((e) => ({ ...e, d: "A" })), ...P.down.map((e) => ({ ...e, d: "D" }))];
    const saved = A.S.stats.xw[key];
    letters = saved && saved.letters ? saved.letters.map((r) => r.split("")) : P.grid.map((r) => r.split("").map((ch) => (ch === "#" ? "#" : " ")));
    done = !!(saved && saved.done);
    revealed = new Set(saved && saved.revealed ? saved.revealed : []);
    checked = false;
    const first = P.across[0] || P.down[0];
    cur = { r: first.r, c: first.c }; dir = P.across[0] ? "A" : "D";
  }
  const isWhite = (r, c) => r >= 0 && c >= 0 && r < N && c < N && P.grid[r][c] !== "#";
  const cellsOf = (e) => [...Array(e.len).keys()].map((k) => (e.d === "A" ? [e.r, e.c + k] : [e.r + k, e.c]));
  const entryAt = (r, c, d) => entries.find((e) => e.d === d && cellsOf(e).some(([rr, cc]) => rr === r && cc === c));
  const curEntry = () => entryAt(cur.r, cur.c, dir) || entryAt(cur.r, cur.c, dir === "A" ? "D" : "A");
  const solvedEntry = (e) => cellsOf(e).every(([r, c], k) => letters[r][c] === e.answer[k]);

  function persist() {
    A.S.stats.xw[key] = { letters: letters.map((r) => r.join("")), done, revealed: [...revealed] };
    A.save("state");
  }

  function render() {
    const e = curEntry();
    if (e) dir = e.d;
    const inWord = new Set(e ? cellsOf(e).map(([r, c]) => r * N + c) : []);
    const nums = {};
    entries.forEach((x) => (nums[x.r * N + x.c] = x.n));
    let grid = "";
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!isWhite(r, c)) { grid += `<div class="sq"></div>`; continue; }
      const ch = letters[r][c].trim();
      const wrong = checked && ch && ch !== P.grid[r][c];
      const cls = ["sq", "w", r === cur.r && c === cur.c ? "cur" : inWord.has(r * N + c) ? "word" : "", wrong ? "bad" : "", done ? "done" : ""].join(" ");
      grid += `<button class="${cls}" data-r="${r}" data-c="${c}" aria-label="Square ${r + 1}-${c + 1}${ch ? ": " + ch : ""}">${nums[r * N + c] ? `<span class="num">${nums[r * N + c]}</span>` : ""}${ch}</button>`;
    }
    const clueList = (arr, d) => `<div><h2>${d === "A" ? "Across" : "Down"}</h2><ol>${arr.map((x) => {
      const ex = entries.find((y) => y.d === d && y.n === x.n);
      return `<li class="${solvedEntry(ex) ? "done" : ""}"><b>${x.n}</b><span>${A.esc(x.clue)}</span></li>`;
    }).join("")}</ol></div>`;
    el.innerHTML = `
      <div class="stack">
        <div class="row" style="justify-content:space-between">
          <span class="chip saffron">Theme: ${A.esc(themeName(P.theme))}</span>
          <span class="muted small">No. ${idx + 1} of ${list.length}</span>
        </div>
        <div class="xw" id="xw">${grid}</div>
        ${done ? doneHtml() : `
          <div class="cluebar"><span>${e ? e.n + (e.d === "A" ? " across" : " down") : ""}</span><span>${e ? A.esc(e.clue) : ""}</span></div>
          ${keyboard()}
          <div class="row center"><button class="btn ghost" id="check">Check</button><button class="btn ghost" id="reveal">Reveal word</button></div>`}
        <div class="clues">${clueList(P.across, "A")}${clueList(P.down, "D")}</div>
        <div class="row" style="justify-content:space-between">
          <button class="linkbtn" id="today">Today's puzzle</button>
          <button class="linkbtn" id="next">Next puzzle →</button>
        </div>
      </div>`;
    bind();
  }
  const THEMES = { time: "time", number: "numbers", colour: "colours", people: "people", transport: "transport", animal: "animals", clothes: "clothes", house: "the house", weather: "weather", money: "money", month: "months", work: "work", drink: "drinks", body: "the body", school: "school", sport: "sport", kitchen: "the kitchen", quantity: "quantities", city: "the city", family: "family", state: "tener expressions", food: "food", place: "places", day: "days", size: "size", emotion: "feelings", health: "health", shop: "shopping", nature: "nature", travel: "travel", personality: "personality", appearance: "appearance", restaurant: "restaurants", hobby: "free time", tech: "technology" };
  const themeName = (t) => THEMES[t] || t;
  function keyboard() {
    const rows = ["QWERTYUIOP", "ASDFGHJKLÑ", "<ZXCVBNM>"];
    return `<div class="kb" aria-label="Keyboard">${rows.map((r) => `<div class="krow">${[...r].map((k) =>
      k === "<" ? `<button class="wide" data-k="back" aria-label="Delete">⌫</button>` :
      k === ">" ? `<button class="wide" data-k="next" aria-label="Next word">Next</button>` :
      `<button data-k="${k}">${k}</button>`).join("")}</div>`).join("")}</div>`;
  }
  function doneHtml() {
    return `<div class="panel stack"><div class="big" style="text-align:center">¡Resuelto!</div>
      ${entries.sort((a, b) => a.n - b.n || a.d.localeCompare(b.d)).map((x) => `<div class="row" style="justify-content:space-between"><span><b>${A.esc(x.display)}</b> <span class="muted small">${A.esc(x.clue)}</span></span>${A.sayBtn(x.display)}</div>`).join("")}</div>`;
  }

  function move(step) {
    const e = curEntry();
    if (!e) return;
    const cs = cellsOf(e);
    const k = cs.findIndex(([r, c]) => r === cur.r && c === cur.c);
    const nk = Math.min(cs.length - 1, Math.max(0, k + step));
    cur = { r: cs[nk][0], c: cs[nk][1] };
  }
  function nextEntry() {
    const sorted = [...entries].sort((a, b) => (a.d === b.d ? a.n - b.n : a.d === "A" ? -1 : 1));
    const e = curEntry();
    let i = sorted.indexOf(e);
    for (let t = 0; t < sorted.length; t++) {
      i = (i + 1) % sorted.length;
      if (!solvedEntry(sorted[i])) break;
    }
    const n = sorted[i];
    dir = n.d;
    const empty = cellsOf(n).find(([r, c]) => !letters[r][c].trim()) || cellsOf(n)[0];
    cur = { r: empty[0], c: empty[1] };
  }
  function type(k) {
    if (done) return;
    checked = false;
    if (k === "back") {
      if (letters[cur.r][cur.c].trim()) letters[cur.r][cur.c] = " ";
      else { move(-1); letters[cur.r][cur.c] = " "; }
    } else if (k === "next") nextEntry();
    else { letters[cur.r][cur.c] = k; move(1); }
    if (entries.every(solvedEntry)) {
      done = true;
      A.activity("games");
      revealed.forEach((w) => A.mistake("es:" + w));
      A.speak(entries.map((x) => x.display).join(", "));
    }
    persist();
    render();
  }
  function bind() {
    el.querySelector("#xw").addEventListener("click", (e) => {
      const b = e.target.closest("[data-r]");
      if (!b) return;
      const r = +b.dataset.r, c = +b.dataset.c;
      if (r === cur.r && c === cur.c) { const o = dir === "A" ? "D" : "A"; if (entryAt(r, c, o)) dir = o; }
      else { cur = { r, c }; if (!entryAt(r, c, dir)) dir = dir === "A" ? "D" : "A"; }
      render();
    });
    el.querySelectorAll(".kb [data-k]").forEach((b) => b.addEventListener("click", () => type(b.dataset.k)));
    const ch = el.querySelector("#check");
    if (ch) ch.addEventListener("click", () => { checked = true; render(); });
    const rv = el.querySelector("#reveal");
    if (rv) rv.addEventListener("click", () => {
      const e = curEntry();
      if (!e) return;
      cellsOf(e).forEach(([r, c], k) => (letters[r][c] = e.answer[k]));
      revealed.add(e.display);
      A.speak(e.display);
      type("next");
    });
    el.querySelector("#next").addEventListener("click", () => { const { ph } = puzzles(); load(idx + 1, ph); render(); });
    el.querySelector("#today").addEventListener("click", () => { const { ph } = puzzles(); load(A.today(), ph); render(); });
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Backspace") { e.preventDefault(); type("back"); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); type("next"); }
    else if (/^[a-zñ]$/i.test(e.key)) { type(A.fold(e.key) === "ñ" ? "Ñ" : e.key.toUpperCase().normalize("NFD")[0]); }
    else if (/^[áéíóúü]$/i.test(e.key)) { type(A.fold(e.key).toUpperCase()); }
  }

  A.views.crucigrama = {
    mount(target) {
      el = target;
      A.setBar("Crucigrama");
      const { ph, list: l } = puzzles();
      list = l;
      if (!list.length) { el.innerHTML = `<p class="note">No crosswords for this phase yet.</p>`; return; }
      load(A.today(), ph);
      render();
      document.addEventListener("keydown", onKey);
    },
    unmount() { document.removeEventListener("keydown", onKey); },
  };
  A.xwDoneToday = () => {
    const { ph, list: l } = puzzles();
    if (!l.length) return false;
    const s = A.S.stats.xw[`${ph}-${A.today() % l.length}`];
    return !!(s && s.done);
  };
})();
