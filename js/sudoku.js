/* Sudoku with Spanish numbers. Engine (pure) + view.
   Modes: "tocar" tap the Spanish word · "escribir" type it (or use the iPhone keyboard's dictation mic)
          "sumas" the pad shows sums like "dos más tres" · "decenas" values are diez…noventa */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------- engine
  const BOX = { 4: [2, 2], 6: [2, 3], 9: [3, 3] }; // [rows, cols] per box
  const GIVENS = { 4: 6, 6: 14, 9: 32 };

  function candidatesAt(g, n, i) {
    const [br, bc] = BOX[n];
    const r = Math.floor(i / n), c = i % n;
    const used = new Set();
    for (let k = 0; k < n; k++) { used.add(g[r * n + k]); used.add(g[k * n + c]); }
    const r0 = r - (r % br), c0 = c - (c % bc);
    for (let a = 0; a < br; a++) for (let b = 0; b < bc; b++) used.add(g[(r0 + a) * n + c0 + b]);
    const out = [];
    for (let v = 1; v <= n; v++) if (!used.has(v)) out.push(v);
    return out;
  }
  function fill(g, n, rnd) {
    const i = g.indexOf(0);
    if (i < 0) return true;
    const cands = candidatesAt(g, n, i);
    for (let k = cands.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [cands[k], cands[j]] = [cands[j], cands[k]]; }
    for (const v of cands) { g[i] = v; if (fill(g, n, rnd)) return true; }
    g[i] = 0;
    return false;
  }
  function countSolutions(g, n, limit = 2) {
    // most-constrained empty cell first
    let best = -1, bestC = null;
    for (let i = 0; i < g.length; i++) {
      if (g[i]) continue;
      const c = candidatesAt(g, n, i);
      if (!c.length) return 0;
      if (!bestC || c.length < bestC.length) { best = i; bestC = c; if (c.length === 1) break; }
    }
    if (best < 0) return 1;
    let total = 0;
    for (const v of bestC) {
      g[best] = v;
      total += countSolutions(g, n, limit - total);
      if (total >= limit) break;
    }
    g[best] = 0;
    return total;
  }
  function generate(n, rnd = Math.random, givens = GIVENS[n]) {
    const sol = new Array(n * n).fill(0);
    fill(sol, n, rnd);
    const puz = sol.slice();
    const order = [...puz.keys()];
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    let filled = n * n;
    for (const i of order) {
      if (filled <= givens) break;
      const keep = puz[i];
      puz[i] = 0;
      if (countSolutions(puz.slice(), n, 2) !== 1) puz[i] = keep;
      else filled--;
    }
    return { n, puzzle: puz, solution: sol };
  }
  const engine = { generate, countSolutions, candidatesAt, BOX, GIVENS };
  if (typeof module !== "undefined" && module.exports) { module.exports = engine; return; }

  // ---------------------------------------------------------------- view
  const A = root.App;
  A.Sudoku = engine;
  const W = A.NUM_WORDS, T = A.TENS;
  let el, st, sel = -1, timerId;

  function word(v) { return st.mode === "decenas" ? T[v] : W[v]; }
  function expression(v) {
    const opts = [];
    for (let b = 1; b < v; b++) opts.push(`${W[v - b]} más ${W[b]}`);
    for (let b = 1; b <= 10 - v; b++) opts.push(`${W[v + b]} menos ${W[b]}`);
    for (let a = 2; a <= 3; a++) if (v % a === 0 && v / a > 1) opts.push(`${W[a]} por ${W[v / a]}`);
    return opts[Math.floor(Math.random() * opts.length)];
  }
  let padOrder = [], padLabels = [];
  function refreshPad() {
    const vals = [...Array(st.n).keys()].map((i) => i + 1);
    if (st.mode === "sumas") { padOrder = A.shuffle(vals); padLabels = padOrder.map(expression); }
    else { padOrder = vals; padLabels = vals.map(word); }
  }

  function newGame(n, mode) {
    const g = generate(n);
    st = { n, mode, puzzle: g.puzzle, solution: g.solution, entries: g.puzzle.slice(), mistakes: 0, start: Date.now(), done: false };
    A.S.stats.sudoku.cur = st;
    A.save("state");
    sel = -1;
    refreshPad();
    render();
  }

  function cellText(v) {
    if (!v) return "";
    if (!A.S.settings.boardWords && st.mode !== "decenas") return String(v);
    return word(v);
  }

  function render() {
    const n = st.n, [br, bc] = BOX[n];
    const useWords = A.S.settings.boardWords || st.mode === "decenas";
    const fs = useWords ? (n === 9 ? 0.24 : n === 6 ? 0.25 : 0.24) : 0.5;
    let cells = "";
    const peers = new Set();
    if (sel >= 0) {
      const r = Math.floor(sel / n), c = sel % n;
      for (let i = 0; i < n * n; i++) {
        const rr = Math.floor(i / n), cc = i % n;
        if (rr === r || cc === c || (Math.floor(rr / br) === Math.floor(r / br) && Math.floor(cc / bc) === Math.floor(c / bc))) peers.add(i);
      }
    }
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n), c = i % n;
      const given = st.puzzle[i] !== 0;
      const v = st.entries[i];
      const bad = v && !given && v !== st.solution[i];
      const style = [
        (c + 1) % bc === 0 && c < n - 1 ? "border-right:2px solid var(--ink)" : "",
        (r + 1) % br === 0 && r < n - 1 ? "border-bottom:2px solid var(--ink)" : "",
        `font-size:calc(100cqw / ${n} * ${fs})`,
      ].filter(Boolean).join(";");
      cells += `<button class="cell${given ? " given" : ""}${i === sel ? " sel" : peers.has(i) ? " peer" : ""}${bad ? " bad" : ""}" data-i="${i}" style="${style}" aria-label="Row ${r + 1}, column ${c + 1}${v ? ": " + word(v) : ""}">${cellText(v)}</button>`;
    }
    const counts = {};
    st.entries.forEach((v, i) => { if (v && v === st.solution[i]) counts[v] = (counts[v] || 0) + 1; });
    const pad = st.mode === "escribir"
      ? `<div class="stack" style="gap:8px">
           <div class="row" style="flex-wrap:nowrap">
             <input class="field" id="sdkIn" autocomplete="off" autocapitalize="off" spellcheck="false" lang="es" placeholder="${sel < 0 ? "Pick a cell first" : "Type the number, e.g. siete"}" enterkeyhint="done">
             <button class="btn" id="sdkPut">OK</button>
           </div>
           <p class="muted small" style="margin:0">Tip: tap the 🎤 on the iPhone keyboard and say the number in Spanish.</p>
         </div>`
      : `<div class="pad" style="grid-template-columns:repeat(${n === 4 ? 2 : 3},1fr)">${padOrder.map((v, k) =>
          `<button data-v="${v}" class="${counts[v] === n && st.mode !== "sumas" ? "used" : ""}">${A.esc(padLabels[k])}</button>`).join("")}</div>`;
    el.innerHTML = `
      <div class="stack">
        <div class="row" style="justify-content:space-between">
          <div class="seg" role="group" aria-label="Board size">${[4, 6, 9].map((k) => `<button data-n="${k}" aria-pressed="${st.n === k}">${k}×${k}</button>`).join("")}</div>
          <span class="chip">Mistakes: ${st.mistakes}</span>
        </div>
        <div class="chips" role="group" aria-label="Mode">${[["tocar", "Tap"], ["escribir", "Type / speak"], ["sumas", "Sums"], ["decenas", "Tens"]].map(([m, l]) =>
          `<button data-mode="${m}" aria-pressed="${st.mode === m}">${l}</button>`).join("")}</div>
        <div class="sudoku" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${n},1fr);gap:1px;background:var(--muted)">${cells}</div>
        ${st.done ? winHtml() : pad}
        <div class="row" style="justify-content:space-between">
          <button class="linkbtn" id="sdkErase">Clear cell</button>
          <label class="opt small" style="padding:0"><input type="checkbox" id="sdkWords" ${A.S.settings.boardWords ? "checked" : ""}> Words on the board</label>
          <button class="linkbtn" id="sdkNew">New puzzle</button>
        </div>
      </div>`;
    bind();
  }
  function winHtml() {
    const secs = Math.round((st.end - st.start) / 1000);
    return `<div class="panel stack" style="text-align:center">
      <div class="big">¡Muy bien!</div>
      <p style="margin:0">Solved in ${Math.floor(secs / 60)} min ${secs % 60} s with ${st.mistakes} ${st.mistakes === 1 ? "mistake" : "mistakes"}.</p>
      <button class="btn" id="sdkAgain">Next puzzle</button></div>`;
  }

  function place(v) {
    if (sel < 0 || st.done || st.puzzle[sel]) return;
    st.entries[sel] = v;
    A.speak(word(v));
    if (v !== st.solution[sel]) {
      st.mistakes++;
      A.mistake(`es:${word(st.solution[sel])}`);
    }
    if (st.entries.every((x, i) => x === st.solution[i])) {
      st.done = true; st.end = Date.now();
      A.activity("games");
      const b = A.S.stats.best; const key = `sudoku${st.n}`;
      const secs = Math.round((st.end - st.start) / 1000);
      if (!b[key] || secs < b[key]) b[key] = secs;
    }
    if (st.mode === "sumas") refreshPad();
    A.save("state");
    render();
    if (st.mode === "escribir" && !st.done) { const i = el.querySelector("#sdkIn"); i && i.focus(); }
  }

  function parseTyped(text) {
    const t = A.fold(text);
    if (/^\d+$/.test(t)) {
      const d = +t;
      const v = st.mode === "decenas" ? d / 10 : d;
      return Number.isInteger(v) && v >= 1 && v <= st.n ? { v, digit: true } : null;
    }
    const list = st.mode === "decenas" ? T : W;
    const v = list.findIndex((w, i) => i >= 1 && w && A.fold(w) === t);
    return v >= 1 && v <= st.n ? { v } : null;
  }

  function bind() {
    el.querySelector(".sudoku").addEventListener("click", (e) => {
      const b = e.target.closest("[data-i]");
      if (!b) return;
      sel = +b.dataset.i;
      render();
      if (st.mode === "escribir") { const i = el.querySelector("#sdkIn"); i && i.focus(); }
    });
    el.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => place(+b.dataset.v)));
    el.querySelectorAll("[data-n]").forEach((b) => b.addEventListener("click", () => newGame(+b.dataset.n, st.mode)));
    el.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.mode === st.mode) return;
      st.mode = b.dataset.mode; refreshPad(); A.save("state"); render();
    }));
    el.querySelector("#sdkNew").addEventListener("click", () => newGame(st.n, st.mode));
    const again = el.querySelector("#sdkAgain");
    if (again) again.addEventListener("click", () => newGame(st.n, st.mode));
    el.querySelector("#sdkErase").addEventListener("click", () => {
      if (sel >= 0 && !st.puzzle[sel] && !st.done) { st.entries[sel] = 0; A.save("state"); render(); }
    });
    el.querySelector("#sdkWords").addEventListener("change", (e) => { A.S.settings.boardWords = e.target.checked; A.save("state"); render(); });
    const inp = el.querySelector("#sdkIn");
    if (inp) {
      const go = () => {
        if (sel < 0) return A.toast("Pick a cell first");
        const r = parseTyped(inp.value);
        if (!r) { A.toast("That isn't a number word for this board"); inp.select(); return; }
        if (r.digit) A.toast(`Accepted: ${word(r.v)}. Saying or typing the word is better practice.`, 2600);
        place(r.v);
      };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
      el.querySelector("#sdkPut").addEventListener("click", go);
    }
  }

  A.views.sudoku = {
    mount(target) {
      el = target;
      A.setBar("Sudoku");
      const saved = A.S.stats.sudoku.cur;
      if (saved && saved.solution && !saved.done) { st = saved; refreshPad(); sel = -1; render(); }
      else newGame(saved ? saved.n : 6, saved ? saved.mode : "tocar");
    },
    unmount() { clearInterval(timerId); },
  };
})(typeof window !== "undefined" ? window : globalThis);
