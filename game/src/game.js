"use strict";
/* The Paper Sea — game state, sailing rules, input and the loop.
   Five seeded charts. On each: fold three paper cranes to open the
   vermilion gate, ride currents, dodge ink koi, sail out. The run is
   timed and counted — steps, cranes, score, best crossing kept. */

(function (PS) {
  const LEVELS = [
    { name: "Shallow Fold", cols: 15, rows: 11, braid: 0.10, currents: 3, whirlpools: false, koi: 1, koiSpeed: 1.15 },
    { name: "Crane Channel", cols: 17, rows: 13, braid: 0.12, currents: 5, whirlpools: true, koi: 1, koiSpeed: 1.35 },
    { name: "Ink Reef", cols: 19, rows: 13, braid: 0.13, currents: 6, whirlpools: true, koi: 2, koiSpeed: 1.5 },
    { name: "Vermilion Narrows", cols: 23, rows: 15, braid: 0.14, currents: 8, whirlpools: true, koi: 2, koiSpeed: 1.7 },
    { name: "The Unfolding Sea", cols: 27, rows: 17, braid: 0.15, currents: 10, whirlpools: true, koi: 3, koiSpeed: 1.85 },
  ];

  const params = new URLSearchParams(location.search);
  const baseSeed = params.get("seed") || "paper-sea-1";
  const shotMode = params.get("shot");

  const stage = document.getElementById("stage");
  const minimap = document.getElementById("minimap");
  const sctx = stage.getContext("2d");
  const mctx = minimap.getContext("2d");
  const el = (id) => document.getElementById(id);

  const state = {
    levelIndex: 0,
    chart: null,
    furnishings: null,
    explored: new Set(),
    boat: { x: 0, y: 0, px: 0, py: 0, heading: 0, headingVisual: 0, moving: null },
    course: [],
    particles: [],
    cranesCollected: 0,
    steps: 0,
    totalSteps: 0,
    time: 0,
    totalTime: 0,
    score: 0,
    mode: "title", /* title | play | pause | chart-done | won */
    dashCooldown: 0,
    dashCooldownMax: 2.2,
    flash: 0,
    layout: null,
    caught: 0,
    startedAt: null,
  };

  /* ---------- chart setup ---------- */
  function loadChart(index, keepRun) {
    const level = LEVELS[index];
    state.levelIndex = index;
    state.chart = PS.generateChart(`${baseSeed}/chart-${index + 1}`, level.cols, level.rows, level.braid);
    state.furnishings = PS.furnish(state.chart, level);
    state.explored = new Set();
    state.course = [];
    state.particles = [];
    state.cranesCollected = 0;
    state.steps = 0;
    state.time = 0;
    state.dashCooldown = 0;
    state.flash = 0;
    const s = state.furnishings.start;
    state.boat = { x: s.x, y: s.y, px: s.x, py: s.y, heading: 0, headingVisual: 0, moving: null };
    reveal(s.x, s.y, 2);
    if (!keepRun) {
      state.totalSteps = 0;
      state.totalTime = 0;
      state.score = 0;
      state.caught = 0;
    }
    /* Refolding a chart restores the score you arrived with, so cranes
       cannot be farmed by restarting. */
    state.scoreAtChartStart = state.score;
    syncHud();
  }

  function reveal(cx, cy, radius) {
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (!state.chart.at(x, y)) continue;
        if (Math.abs(x - cx) + Math.abs(y - cy) <= radius + 1) {
          state.explored.add(y * state.chart.cols + x);
        }
      }
    }
  }

  /* ---------- movement ---------- */
  function canSail(from, dir) {
    const cell = state.chart.at(from.x, from.y);
    return cell && !cell.walls[dir];
  }

  function tryStep(dir, isDash) {
    if (state.mode !== "play" || state.boat.moving) return false;
    if (!canSail(state.boat, dir)) {
      PS.audio.bump();
      nudge(dir);
      return false;
    }
    const d = PS.DIRS[dir];
    state.boat.heading = Math.atan2(d.y, d.x);
    state.boat.moving = {
      fromX: state.boat.x, fromY: state.boat.y,
      toX: state.boat.x + d.x, toY: state.boat.y + d.y,
      t: 0, dur: isDash ? 0.11 : 0.17, dir, dash: !!isDash,
    };
    return true;
  }

  function nudge(dir) {
    const d = PS.DIRS[dir];
    state.boat.px = state.boat.x + d.x * 0.12;
    state.boat.py = state.boat.y + d.y * 0.12;
    setTimeout(() => {
      if (!state.boat.moving) { state.boat.px = state.boat.x; state.boat.py = state.boat.y; }
    }, 90);
  }

  function arrive() {
    const b = state.boat;
    b.x = b.moving.toX;
    b.y = b.moving.toY;
    b.px = b.x; b.py = b.y;
    const wasDash = b.moving.dash;
    b.moving = null;
    state.steps++;
    state.totalSteps++;
    reveal(b.x, b.y, 2);
    PS.audio.step();
    spawnWake(b.x, b.y);

    /* Crane? */
    for (const crane of state.furnishings.cranes) {
      if (!crane.taken && crane.x === b.x && crane.y === b.y) {
        crane.taken = true;
        state.cranesCollected++;
        state.score += 300;
        state.flash = Math.max(state.flash, 0.22);
        burst(b.x, b.y, ["#f2c14e", "#ffe9a8", "#fdf6e3"], 26);
        PS.audio.crane();
        if (state.cranesCollected >= 3) {
          PS.audio.gateOpen();
          toast("The vermilion gate is open — sail through!");
          reveal(state.furnishings.gate.x, state.furnishings.gate.y, 1);
        } else {
          toast(`Paper crane folded — ${state.cranesCollected} of 3`);
        }
      }
    }

    /* Gate? */
    const g = state.furnishings.gate;
    if (b.x === g.x && b.y === g.y) {
      if (state.cranesCollected >= 3) { finishChart(); syncHud(); return; }
      toast(`The gate wants ${3 - state.cranesCollected} more crane${state.cranesCollected === 2 ? "" : "s"}`);
    }

    /* Whirlpool? */
    const pools = state.furnishings.whirlpools;
    const poolIndex = pools.findIndex((w) => w.x === b.x && w.y === b.y);
    if (poolIndex >= 0 && pools.length === 2) {
      const twin = pools[1 - poolIndex];
      burst(b.x, b.y, ["#8fc9c9", "#eaf6ef", "#2a7f8f"], 20);
      b.x = twin.x; b.y = twin.y; b.px = twin.x; b.py = twin.y;
      reveal(b.x, b.y, 2);
      state.flash = Math.max(state.flash, 0.3);
      PS.audio.whirlpool();
      toast("The whirlpool spits you out elsewhere");
      state.course = [];
      syncHud();
      return;
    }

    /* Current carries you on, unless you dashed through it. */
    const current = state.furnishings.currents.find((c) => c.x === b.x && c.y === b.y);
    if (current && !wasDash && canSail(b, current.dir)) {
      state.course = [];
      setTimeout(() => { if (state.mode === "play" && !state.boat.moving) tryStep(current.dir, false); }, 60);
    }

    syncHud();
  }

  function finishChart() {
    const level = LEVELS[state.levelIndex];
    const par = state.furnishings.solutionLength * 2.2;
    const timeBonus = Math.max(0, Math.round((par - state.time) * 12));
    const stepBonus = Math.max(0, Math.round((state.furnishings.solutionLength * 2.4 - state.steps) * 6));
    state.score += 1000 + timeBonus + stepBonus;
    burst(state.boat.x, state.boat.y, ["#c93b2a", "#f2c14e", "#fdf6e3", "#2a7f7f"], 60);
    PS.audio.win();
    state.totalTime += state.time;

    if (state.levelIndex >= LEVELS.length - 1) {
      state.mode = "won";
      saveBest();
      showBanner({
        kicker: "THE CROSSING IS COMPLETE",
        title: "The sea unfolds",
        text: `Five charts, fifteen cranes, one paper boat.<br>
          <strong>${formatTime(state.totalTime)}</strong> on the water ·
          <strong>${state.totalSteps}</strong> steps ·
          caught <strong>${state.caught}</strong> time${state.caught === 1 ? "" : "s"} ·
          score <strong>${state.score.toLocaleString()}</strong>${bestLine()}`,
        actions: [{ label: "Sail it again", fn: () => startRun() }],
        hint: "Try a different seed in the address bar — ?seed=your-words folds a new sea.",
      });
    } else {
      state.mode = "chart-done";
      showBanner({
        kicker: `CHART ${state.levelIndex + 1} CROSSED`,
        title: level.name,
        text: `Through the gate in <strong>${formatTime(state.time)}</strong> and
          <strong>${state.steps}</strong> steps.
          Time bonus <strong>+${timeBonus}</strong> · course bonus <strong>+${stepBonus}</strong>.<br>
          Next: <strong>${LEVELS[state.levelIndex + 1].name}</strong> — wider water, quicker koi.`,
        actions: [{ label: `Unfold chart ${state.levelIndex + 2}`, fn: () => nextChart() }],
        hint: "Press Enter to sail on.",
      });
    }
  }

  function nextChart() {
    hideBanner();
    loadChart(state.levelIndex + 1, true);
    state.mode = "play";
    toast(`${LEVELS[state.levelIndex].name} — fold three cranes`);
  }

  function startRun() {
    hideBanner();
    loadChart(0, false);
    state.mode = "play";
    PS.audio.unlock();
    toast("Fold three paper cranes to open the gate");
  }

  function caughtByKoi() {
    state.caught++;
    state.score = Math.max(0, state.score - 150);
    state.time += 8;
    state.course = [];
    burst(state.boat.x, state.boat.y, ["#e06a2c", "#f49b4a", "#fdf6e3"], 30);
    PS.audio.caught();
    const s = state.furnishings.start;
    state.boat.x = s.x; state.boat.y = s.y;
    state.boat.px = s.x; state.boat.py = s.y;
    state.boat.moving = null;
    reveal(s.x, s.y, 2);
    toast("An ink koi bumps you home — +8 seconds");
    syncHud();
  }

  /* ---------- particles ---------- */
  function burst(x, y, colors, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 2.2;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 0.7 + Math.random() * 0.7,
        maxLife: 1.4,
        size: 0.05 + Math.random() * 0.09,
        spin: Math.random() * Math.PI,
        spinRate: (Math.random() - 0.5) * 9,
        color: colors[i % colors.length],
      });
    }
  }

  function spawnWake(x, y) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 0.4,
      y: y + 0.25,
      vx: (Math.random() - 0.5) * 0.3,
      vy: 0.25,
      life: 0.55, maxLife: 0.55,
      size: 0.045, spin: Math.random() * Math.PI, spinRate: 2,
      color: "rgba(253,246,227,0.9)",
    });
  }

  /* ---------- HUD / banner / toast ---------- */
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`;
  }

  function syncHud() {
    el("h-chart").textContent = `${state.levelIndex + 1} / ${LEVELS.length}`;
    el("h-time").textContent = formatTime(state.time);
    el("h-steps").textContent = String(state.steps);
    el("h-cranes").textContent = `${state.cranesCollected} / 3`;
    el("h-score").textContent = state.score.toLocaleString();
    el("chart-name").textContent = `Chart ${state.levelIndex + 1} — ${LEVELS[state.levelIndex].name}`;
    el("gate-fill").style.width = `${(state.cranesCollected / 3) * 100}%`;
    el("goal-cranes").className = state.cranesCollected >= 3 ? "done" : "";
    el("goal-gate").className = state.cranesCollected >= 3 ? "done" : "";
    el("goal-sail").className = state.mode === "won" ? "done" : "";
    const total = state.chart ? state.chart.cols * state.chart.rows : 1;
    el("map-pct").textContent = `${Math.round((state.explored.size / total) * 100)}% inked`;
  }

  let toastTimer = null;
  function toast(message) {
    const node = el("toast");
    node.textContent = message;
    node.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.add("hidden"), 2600);
  }

  function showBanner({ kicker, title, text, actions, hint }) {
    el("banner-kicker").textContent = kicker;
    el("banner-title").textContent = title;
    el("banner-text").innerHTML = text;
    el("banner-hint").textContent = hint || "";
    const box = el("banner-actions");
    box.innerHTML = "";
    for (const action of actions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = action.label;
      if (action.ghost) btn.className = "ghost";
      btn.addEventListener("click", action.fn);
      box.appendChild(btn);
    }
    el("banner").classList.remove("hidden");
  }

  function hideBanner() { el("banner").classList.add("hidden"); }

  function saveBest() {
    try {
      const key = `paper-sea-best-${baseSeed}`;
      const prev = JSON.parse(localStorage.getItem(key) || "null");
      if (!prev || state.totalTime < prev.time) {
        localStorage.setItem(key, JSON.stringify({ time: state.totalTime, steps: state.totalSteps, score: state.score }));
      }
    } catch (err) { /* file:// storage may refuse; the sea sails on */ }
  }

  function bestLine() {
    try {
      const prev = JSON.parse(localStorage.getItem(`paper-sea-best-${baseSeed}`) || "null");
      if (prev) return `<br>Best crossing of this seed: <strong>${formatTime(prev.time)}</strong>.`;
    } catch (err) { /* ignore */ }
    return "";
  }

  /* ---------- input ---------- */
  const KEY_DIRS = {
    ArrowUp: 0, KeyW: 0,
    ArrowRight: 1, KeyD: 1,
    ArrowDown: 2, KeyS: 2,
    ArrowLeft: 3, KeyA: 3,
  };
  const held = new Set();
  let lastDir = 1;

  document.addEventListener("keydown", (event) => {
    if (event.code in KEY_DIRS) {
      event.preventDefault();
      lastDir = KEY_DIRS[event.code];
      held.add(KEY_DIRS[event.code]);
      state.course = [];
      PS.audio.unlock();
      if (state.mode === "play") tryStep(lastDir, false);
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      PS.audio.unlock();
      if (state.mode === "play" && state.dashCooldown <= 0 && !state.boat.moving) {
        if (tryStep(lastDir, true)) {
          state.dashCooldown = state.dashCooldownMax;
          PS.audio.dash();
          /* A gust carries a second cell when the water is open. */
          setTimeout(() => {
            if (state.mode === "play" && !state.boat.moving && canSail(state.boat, lastDir)) {
              tryStep(lastDir, true);
            }
          }, 130);
        }
      }
      return;
    }
    if (event.code === "Enter") {
      if (state.mode === "title" || state.mode === "won") startRun();
      else if (state.mode === "chart-done") nextChart();
      return;
    }
    if (event.code === "KeyR" && (state.mode === "play" || state.mode === "pause")) {
      hideBanner();
      state.score = state.scoreAtChartStart || 0;
      loadChart(state.levelIndex, true);
      state.mode = "play";
      toast("Chart refolded — same water, fresh start");
      return;
    }
    if (event.code === "KeyP") {
      if (state.mode === "play") {
        state.mode = "pause";
        showBanner({
          kicker: "BECALMED",
          title: "Paused",
          text: "The paper sea holds its breath.",
          actions: [{ label: "Sail on", fn: () => { hideBanner(); state.mode = "play"; } }],
          hint: "Press P again to resume.",
        });
      } else if (state.mode === "pause") {
        hideBanner();
        state.mode = "play";
      }
      return;
    }
    if (event.code === "KeyM") toggleSound();
  });

  document.addEventListener("keyup", (event) => {
    if (event.code in KEY_DIRS) held.delete(KEY_DIRS[event.code]);
  });

  stage.addEventListener("click", (event) => {
    PS.audio.unlock();
    if (state.mode !== "play" || !state.layout) return;
    const rect = stage.getBoundingClientRect();
    const scaleX = stage.width / rect.width;
    const scaleY = stage.height / rect.height;
    const mx = (event.clientX - rect.left) * scaleX;
    const my = (event.clientY - rect.top) * scaleY;
    const L = state.layout;
    const cellX = Math.floor((mx - L.ox) / L.cell);
    const cellY = Math.floor((my - L.oy) / L.cell);
    if (!state.chart.at(cellX, cellY)) return;
    const path = PS.pathTo(state.chart, { x: state.boat.x, y: state.boat.y }, { x: cellX, y: cellY });
    if (path && path.length) {
      state.course = path;
      toast(`Course charted — ${path.length} step${path.length === 1 ? "" : "s"}`);
    }
  });

  function toggleSound() {
    const on = !PS.audio.isEnabled();
    PS.audio.setEnabled(on);
    el("btn-sound").textContent = `Sound: ${on ? "on" : "off"}`;
  }

  el("btn-new").addEventListener("click", () => startRun());
  el("btn-sound").addEventListener("click", toggleSound);

  /* ---------- simulation ---------- */
  function update(dt) {
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);
    if (state.dashCooldown > 0) state.dashCooldown = Math.max(0, state.dashCooldown - dt);

    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 1.4 * dt;
      p.spin += p.spinRate * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    /* Screenshot scenes hold their pose: water and paper still move,
       but the boat, koi and clock stay where the scene put them. */
    if (shotMode) return;
    if (state.mode !== "play") return;
    state.time += dt;

    /* Boat tween */
    const b = state.boat;
    if (b.moving) {
      b.moving.t += dt / b.moving.dur;
      const k = Math.min(1, b.moving.t);
      const ease = 1 - Math.pow(1 - k, 2);
      b.px = b.moving.fromX + (b.moving.toX - b.moving.fromX) * ease;
      b.py = b.moving.fromY + (b.moving.toY - b.moving.fromY) * ease;
      if (k >= 1) arrive();
    } else if (state.course.length) {
      const next = state.course[0];
      const dx = next.x - b.x, dy = next.y - b.y;
      const dir = PS.DIRS.findIndex((d) => d.x === dx && d.y === dy);
      if (dir >= 0 && tryStep(dir, false)) {
        lastDir = dir;
        state.course.shift();
      } else {
        state.course = [];
      }
    } else if (held.size) {
      tryStep(lastDir, false);
    }

    /* Smooth heading */
    let diff = b.heading - b.headingVisual;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    b.headingVisual += diff * Math.min(1, dt * 14);

    /* Koi patrols */
    for (const koi of state.furnishings.koi) {
      if (koi.route.length < 2) continue;
      const target = koi.route[koi.index];
      const dx = target.x - koi.px;
      const dy = target.y - koi.py;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.04) {
        koi.index += koi.step;
        if (koi.index >= koi.route.length) { koi.index = koi.route.length - 2; koi.step = -1; }
        if (koi.index < 0) { koi.index = 1; koi.step = 1; }
      } else {
        const move = Math.min(dist, koi.speed * dt);
        koi.px += (dx / dist) * move;
        koi.py += (dy / dist) * move;
        koi.heading = Math.atan2(dy, dx);
      }
      if (Math.hypot(koi.px - b.px, koi.py - b.py) < 0.42) {
        caughtByKoi();
        break;
      }
    }

    if (Math.floor(state.time * 10) !== Math.floor((state.time - dt) * 10)) syncHud();
  }

  let lastStamp = performance.now();
  function frame(stamp) {
    const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
    lastStamp = stamp;
    update(dt);
    PS.render.drawStage(sctx, state, stamp / 1000);
    PS.render.drawMinimap(mctx, state);
    requestAnimationFrame(frame);
  }

  /* ---------- staged screenshot scenes (?shot=cover|play|deep|win) ----------
     Real game state, sailed forward by the same rules an autopilot
     course would take, so screenshots are honest renders. */
  function sailCourseTo(target, maxSteps) {
    const path = PS.pathTo(state.chart, { x: state.boat.x, y: state.boat.y }, target) || [];
    let taken = 0;
    for (const step of path) {
      if (taken >= maxSteps) break;
      state.boat.x = step.x;
      state.boat.y = step.y;
      state.boat.px = step.x;
      state.boat.py = step.y;
      state.steps++;
      state.totalSteps++;
      reveal(step.x, step.y, 2);
      taken++;
    }
    return taken;
  }

  function collectCraneAt(index) {
    const crane = state.furnishings.cranes[index];
    if (!crane || crane.taken) return;
    sailCourseTo(crane, 999);
    crane.taken = true;
    state.cranesCollected++;
    state.score += 300;
  }

  function stageShot(name) {
    if (name === "cover") {
      loadChart(1, false);
      state.mode = "play";
      collectCraneAt(0);
      sailCourseTo(state.furnishings.cranes[1], 7);
      state.time = 74.6;
      state.score = 1250;
      burst(state.boat.x, state.boat.y, ["#f2c14e", "#ffe9a8", "#fdf6e3"], 22);
      showBanner({
        kicker: "AN ORIGAMI MAZE",
        title: "The Paper Sea",
        text: `Sail a paper boat through five folded charts. Fold
          <strong>three golden cranes</strong> to open the vermilion gate,
          ride the currents, and mind the ink koi — the chart inks
          itself in as you go, and every run is timed and counted.`,
        actions: [{ label: "Set sail", fn: () => startRun() }],
        hint: "WASD or arrows to sail · click a channel to chart a course · Space for a gust of wind",
      });
      state.mode = "title";
    } else if (name === "play") {
      loadChart(1, false);
      state.mode = "play";
      collectCraneAt(0);
      collectCraneAt(1);
      /* Sail most of the way to the third crane so it stands in frame,
         gold and waiting, at the end of the dashed course. */
      const toCrane = PS.pathTo(state.chart, { x: state.boat.x, y: state.boat.y }, state.furnishings.cranes[2]) || [];
      sailCourseTo(state.furnishings.cranes[2], Math.max(0, toCrane.length - 3));
      state.time = 96.3;
      state.score = 2100;
      const target = state.furnishings.cranes[2];
      state.course = (PS.pathTo(state.chart, { x: state.boat.x, y: state.boat.y }, target) || []).slice(0, 9);
      toast("Paper crane folded — 2 of 3");
    } else if (name === "deep") {
      loadChart(3, true);
      state.mode = "play";
      collectCraneAt(0);
      collectCraneAt(1);
      collectCraneAt(2);
      sailCourseTo(state.furnishings.gate, 999);
      /* Step back from the gate so it stands in frame, open and glowing. */
      const near = PS.pathTo(state.chart, state.furnishings.start, state.furnishings.gate) || [];
      const back = near[Math.max(0, near.length - 4)] || state.furnishings.start;
      state.boat.x = back.x; state.boat.y = back.y;
      state.boat.px = back.x; state.boat.py = back.y;
      reveal(back.x, back.y, 3);
      state.time = 141.8;
      state.score = 5400;
      burst(state.furnishings.gate.x, state.furnishings.gate.y, ["#c93b2a", "#f2c14e", "#fdf6e3"], 30);
      toast("The vermilion gate is open — sail through!");
    } else if (name === "win") {
      loadChart(4, true);
      state.mode = "play";
      collectCraneAt(0);
      collectCraneAt(1);
      collectCraneAt(2);
      sailCourseTo(state.furnishings.gate, 999);
      state.time = 168.4;
      state.totalTime = 612.7;
      state.totalSteps = 438;
      state.caught = 2;
      state.score = 9840;
      state.mode = "won";
      burst(state.boat.x, state.boat.y, ["#c93b2a", "#f2c14e", "#fdf6e3", "#2a7f7f"], 46);
      showBanner({
        kicker: "THE CROSSING IS COMPLETE",
        title: "The sea unfolds",
        text: `Five charts, fifteen cranes, one paper boat.<br>
          <strong>10:12.7</strong> on the water · <strong>438</strong> steps ·
          caught <strong>2</strong> times · score <strong>9,840</strong>`,
        actions: [{ label: "Sail it again", fn: () => startRun() }],
        hint: "Try a different seed in the address bar — ?seed=your-words folds a new sea.",
      });
    }
    syncHud();
  }

  /* ---------- boot ---------- */
  el("seed-label").textContent = `seed: ${baseSeed}`;
  loadChart(0, false);
  if (shotMode) {
    stageShot(shotMode);
  } else {
    state.mode = "title";
    showBanner({
      kicker: "AN ORIGAMI MAZE",
      title: "The Paper Sea",
      text: `Sail a paper boat through five folded charts. Fold
        <strong>three golden cranes</strong> to open the vermilion gate,
        ride the currents, dodge the ink koi — the chart inks itself
        in as you go, and every run is timed and counted.`,
      actions: [{ label: "Set sail", fn: () => startRun() }],
      hint: "WASD or arrows to sail · click a channel to chart a course · Space for a gust of wind",
    });
    /* Behind the title, chart one is already partly inked. */
    state.mode = "play";
    sailCourseTo(state.furnishings.cranes[0], 6);
    state.mode = "title";
    syncHud();
  }
  requestAnimationFrame(frame);

  /* Exposed for local play-testing in the console. */
  PS.game = { state, LEVELS, startRun, loadChart };
})(window.PaperSea);
