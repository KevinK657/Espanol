/* Grupos: find four groups of four. Press and hold a tile to see the English (counts as a hint). */
(function () {
  "use strict";
  const A = window.App;
  const CATS = {
    food: ["Comida", "Food"], drink: ["Bebidas", "Drinks"], family: ["Familia", "Family"], body: ["El cuerpo", "The body"],
    house: ["La casa", "The house"], city: ["La ciudad", "In town"], clothes: ["Ropa", "Clothes"], colour: ["Colores", "Colours"],
    animal: ["Animales", "Animals"], transport: ["Transporte", "Transport"], weather: ["El tiempo", "Weather"], number: ["Números", "Numbers"],
    month: ["Meses", "Months"], day: ["Días", "Days of the week"], season: ["Estaciones", "Seasons"], work: ["Trabajo", "Work"],
    school: ["Estudios", "School"], emotion: ["Emociones", "Feelings"], kitchen: ["En la cocina", "In the kitchen"], sport: ["Deporte", "Sport"],
    nature: ["Naturaleza", "Nature"], tech: ["Tecnología", "Technology"], hobby: ["Ocio", "Free time"], money: ["Dinero", "Money"],
    travel: ["Viajes", "Travel"], people: ["Personas", "People"], question: ["Preguntas", "Question words"], greeting: ["Saludos", "Greetings & politeness"],
    size: ["Tamaño", "Size"], direction: ["Direcciones", "Directions"], health: ["Salud", "Health"], shop: ["De compras", "Shopping"],
    restaurant: ["Restaurante", "Restaurant"], personality: ["Personalidad", "Personality"], appearance: ["Aspecto", "Appearance"],
    media: ["Medios", "Media"], frequency: ["Frecuencia", "How often"], state: ["Con «tener»", "Go with tener"], place: ["¿Dónde?", "Where"],
    connector: ["Conectores", "Connectors"], opinion: ["Opinar", "Opinions"], meal: ["Comidas del día", "Meals"],
  };

  let el, P, solved, selected, mistakes, hints, guesses, mode, order, finished, peekT, pressTile;

  function dailyPool() {
    const ph = A.S.settings.phase;
    let pool = A.D.grupos.filter((p) => p.phase === ph);
    if (!pool.length) pool = A.D.grupos.filter((p) => p.phase <= ph);
    return pool;
  }
  function dailyPuzzle() { const pool = dailyPool(); return pool[A.today() % pool.length]; }
  function practicePuzzle() {
    const pool = A.D.grupos.filter((p) => p.phase <= A.S.settings.phase);
    const fresh = pool.filter((p) => !(A.S.stats.grupos[p.id] && A.S.stats.grupos[p.id].won));
    const list = fresh.length ? fresh : pool;
    return list[Math.floor(Math.random() * list.length)];
  }
  function randomPuzzle() {
    const byCat = {};
    for (const w of A.words()) {
      if (!CATS[w[5]] || w[0].length > 14) continue;
      (byCat[w[5]] = byCat[w[5]] || []).push(w);
    }
    const cats = A.shuffle(Object.keys(byCat).filter((c) => byCat[c].length >= 4)).slice(0, 4);
    const used = new Set();
    const groups = cats.map((c, i) => {
      const ws = A.shuffle(byCat[c].filter((w) => !used.has(w[0]))).slice(0, 4);
      ws.forEach((w) => used.add(w[0]));
      return { es: CATS[c][0], en: CATS[c][1], level: i + 1, words: ws.map((w) => [w[0], w[1]]) };
    });
    return { id: "random", phase: A.S.settings.phase, groups };
  }

  function start(m) {
    mode = m;
    P = m === "daily" ? dailyPuzzle() : m === "practice" ? practicePuzzle() : randomPuzzle();
    solved = []; selected = new Set(); mistakes = 0; hints = 0; guesses = new Set(); finished = false;
    order = A.shuffle(P.groups.flatMap((g) => g.words.map((w) => w[0])));
    render();
  }
  const groupOf = (word) => P.groups.findIndex((g) => g.words.some((w) => w[0] === word));
  const enOf = (word) => { for (const g of P.groups) for (const w of g.words) if (w[0] === word) return w[1]; return ""; };

  function render() {
    const already = mode === "daily" && A.S.stats.grupos[P.id] && A.S.stats.grupos[P.id].day === A.today();
    const bands = solved.map((gi) => band(P.groups[gi])).join("");
    const left = order.filter((w) => !solved.includes(groupOf(w)));
    el.innerHTML = `
      <div class="stack">
        <div class="seg" role="group" aria-label="Puzzle type">
          ${[["daily", "Today"], ["practice", "Practice"], ["random", "Random"]].map(([m, l]) => `<button data-m="${m}" aria-pressed="${mode === m}">${l}</button>`).join("")}
        </div>
        <p class="muted small" style="margin:0">Find 4 groups of 4. Press and hold a word to see the English.</p>
        <div class="solved">${bands}</div>
        ${finished ? "" : `<div class="tiles" id="tiles">${left.map((w) => `<button data-w="${A.esc(w)}" aria-pressed="${selected.has(w)}">${A.esc(w)}</button>`).join("")}</div>`}
        ${finished ? endHtml(already) : `
        <div class="row" style="justify-content:space-between">
          <div class="dots" aria-label="${4 - mistakes} mistakes left">Mistakes left ${[0, 1, 2, 3].map((i) => `<i class="${i < mistakes ? "gone" : ""}"></i>`).join("")}</div>
          <span class="muted small">Hints: ${hints}</span>
        </div>
        <div class="row center">
          <button class="btn ghost" id="shuffle">Shuffle</button>
          <button class="btn ghost" id="clear">Deselect</button>
          <button class="btn" id="submit" ${selected.size === 4 ? "" : "disabled"}>Submit</button>
        </div>`}
      </div>`;
    bind();
  }
  function band(g) {
    return `<div class="band lv${g.level}"><b>${A.esc(g.es)}</b><span>${A.esc(g.en)}</span>
      <div class="words">${g.words.map((w) => A.esc(w[0])).join(" · ")}</div>
      <span>${g.words.map((w) => A.esc(w[1])).join(" · ")}</span></div>`;
  }
  function endHtml(already) {
    const won = solved.length === 4 && mistakes < 4;
    return `<div class="panel stack" style="text-align:center">
      <div class="big">${won ? "¡Genial!" : "¡Ánimo!"}</div>
      <p style="margin:0">${won ? `Solved with ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"} and ${hints} ${hints === 1 ? "hint" : "hints"}.` : "Here are the answers. The words you missed have been added to Repaso."}</p>
      ${already && mode === "daily" ? `<p class="muted small" style="margin:0">That was today's puzzle. Practice and Random have more.</p>` : ""}
      <div class="row center"><button class="btn" id="again">${mode === "daily" ? "Play a practice puzzle" : "Next puzzle"}</button></div></div>`;
  }

  function finish(won) {
    finished = true;
    if (!won) {
      P.groups.forEach((g, gi) => { if (!solved.includes(gi)) { solved.push(gi); g.words.forEach((w) => A.mistake("es:" + w[0])); } });
    }
    A.activity("games");
    if (P.id !== "random") {
      const prev = A.S.stats.grupos[P.id] || {};
      A.S.stats.grupos[P.id] = { won: prev.won || won, mistakes, hints, day: A.today() };
    }
    A.save("state");
    render();
  }

  function submit() {
    if (selected.size !== 4) return;
    const key = [...selected].sort().join("|");
    if (guesses.has(key)) { A.toast("You've already tried that one"); return; }
    guesses.add(key);
    const gs = [...selected].map(groupOf);
    const counts = {};
    gs.forEach((g) => (counts[g] = (counts[g] || 0) + 1));
    const top = Math.max(...Object.values(counts));
    if (top === 4) {
      const gi = gs[0];
      solved.push(gi);
      selected.clear();
      A.speak(P.groups[gi].words.map((w) => w[0]).join(", "));
      if (solved.length === 4) return finish(true);
      render();
      return;
    }
    mistakes++;
    A.toast(top === 3 ? "¡Casi! Just one word is wrong." : "No, that's not a group.");
    el.querySelectorAll("#tiles [aria-pressed=true]").forEach((b) => { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); });
    if (mistakes >= 4) setTimeout(() => finish(false), 600);
    else setTimeout(render, 400);
  }

  function bind() {
    el.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => start(b.dataset.m)));
    const again = el.querySelector("#again");
    if (again) again.addEventListener("click", () => start(mode === "daily" ? "practice" : mode));
    if (finished) return;
    el.querySelector("#shuffle").addEventListener("click", () => { A.shuffle(order); render(); });
    el.querySelector("#clear").addEventListener("click", () => { selected.clear(); render(); });
    el.querySelector("#submit").addEventListener("click", submit);
    const tiles = el.querySelector("#tiles");
    tiles.addEventListener("contextmenu", (e) => e.preventDefault());
    tiles.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-w]");
      if (!b) return;
      pressTile = { b, peeked: false };
      clearTimeout(peekT);
      peekT = setTimeout(() => {
        pressTile.peeked = true;
        hints++;
        const p = document.createElement("span");
        p.className = "peek"; p.textContent = enOf(b.dataset.w);
        b.appendChild(p);
        A.speak(b.dataset.w);
      }, 450);
    });
    const end = (e) => {
      clearTimeout(peekT);
      if (!pressTile) return;
      const { b, peeked } = pressTile;
      pressTile = null;
      if (peeked) { setTimeout(render, 900); return; }
      if (e.type !== "pointerup") return;
      const w = b.dataset.w;
      if (selected.has(w)) selected.delete(w);
      else if (selected.size < 4) selected.add(w);
      b.setAttribute("aria-pressed", selected.has(w));
      el.querySelector("#submit").disabled = selected.size !== 4;
    };
    tiles.addEventListener("pointerup", end);
    tiles.addEventListener("click", (e) => { // keyboard activation (Enter/Space) has detail 0
      const b = e.target.closest("[data-w]");
      if (!b || e.detail !== 0) return;
      const w = b.dataset.w;
      if (selected.has(w)) selected.delete(w); else if (selected.size < 4) selected.add(w);
      b.setAttribute("aria-pressed", selected.has(w));
      el.querySelector("#submit").disabled = selected.size !== 4;
    });
    tiles.addEventListener("pointercancel", end);
    tiles.addEventListener("pointerleave", (e) => { if (e.target === tiles) end(e); });
  }

  A.views.grupos = {
    mount(target) { el = target; A.setBar("Grupos"); start("daily"); },
    unmount() { clearTimeout(peekT); },
  };
  A.gruposDoneToday = () => { const p = dailyPuzzle(); const s = p && A.S.stats.grupos[p.id]; return !!(s && s.day === A.today()); };
})();
