"use strict";
/* The Paper Sea — all painting. The sea is drawn fresh every frame on
   canvas: ink-ridge walls, folded-paper water, a paper boat, gold
   cranes, a vermilion gate, ink koi. No images are loaded. */

window.PaperSea = window.PaperSea || {};

(function (PS) {
  const PALETTES = [
    { deep: "#1d4e63", mid: "#2a7f8f", light: "#8fc9c9", foam: "#eaf6ef", ink: "#173a52", sky: "#f7e3b0" },
    { deep: "#274b73", mid: "#3a6ea5", light: "#9fc6e8", foam: "#eef6fb", ink: "#1d3557", sky: "#f6d8a8" },
    { deep: "#1f4d4a", mid: "#2a7f7f", light: "#93d3b8", foam: "#ecf7ee", ink: "#173f3a", sky: "#f2e2ae" },
    { deep: "#3a3f6e", mid: "#5a5f9e", light: "#b3b8e8", foam: "#f0f0fa", ink: "#2b2f52", sky: "#f6cf9e" },
    { deep: "#4a2c50", mid: "#7a4a72", light: "#d3a6c9", foam: "#faf0f6", ink: "#38203e", sky: "#f8d9a0" },
  ];

  function cellHash(x, y, salt) {
    let h = (x * 374761393 + y * 668265263 + salt * 974634) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  function layout(state, w, h) {
    const pad = 26;
    const cell = Math.min((w - pad * 2) / state.chart.cols, (h - pad * 2) / state.chart.rows);
    const gw = cell * state.chart.cols;
    const gh = cell * state.chart.rows;
    return { cell, ox: (w - gw) / 2, oy: (h - gh) / 2, gw, gh };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawWater(ctx, state, L, t) {
    const pal = PALETTES[state.levelIndex % PALETTES.length];
    const grad = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
    grad.addColorStop(0, pal.sky);
    grad.addColorStop(0.24, pal.light);
    grad.addColorStop(0.62, pal.mid);
    grad.addColorStop(1, pal.deep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    /* Sun disc and distant folded mountains, like a paper backdrop. */
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "#fdf3d0";
    ctx.beginPath();
    ctx.arc(ctx.canvas.width - 118, 74, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(201,59,42,0.82)";
    ctx.beginPath();
    ctx.arc(ctx.canvas.width - 118, 74, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = "rgba(29,53,87,0.20)";
    ctx.beginPath();
    ctx.moveTo(0, L.oy + 6);
    for (let x = 0; x <= ctx.canvas.width; x += 46) {
      const peak = 26 + cellHash(Math.floor(x / 46), 7, state.levelIndex) * 44;
      ctx.lineTo(x + 23, L.oy + 6 - peak);
      ctx.lineTo(x + 46, L.oy + 6);
    }
    ctx.lineTo(ctx.canvas.width, L.oy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* The chart sheet itself. */
    ctx.save();
    ctx.shadowColor = "rgba(10,24,42,0.45)";
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 12;
    roundRect(ctx, L.ox - 12, L.oy - 12, L.gw + 24, L.gh + 24, 16);
    ctx.fillStyle = "#f6ecd2";
    ctx.fill();
    ctx.restore();

    const sea = ctx.createLinearGradient(L.ox, L.oy, L.ox, L.oy + L.gh);
    sea.addColorStop(0, pal.light);
    sea.addColorStop(0.55, pal.mid);
    sea.addColorStop(1, pal.deep);
    roundRect(ctx, L.ox, L.oy, L.gw, L.gh, 8);
    ctx.fillStyle = sea;
    ctx.fill();

    /* Drifting wave strokes, deterministic per cell. */
    ctx.save();
    roundRect(ctx, L.ox, L.oy, L.gw, L.gh, 8);
    ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.20)";
    ctx.lineWidth = 1.6;
    for (let y = 0; y < state.chart.rows; y++) {
      for (let x = 0; x < state.chart.cols; x++) {
        const r = cellHash(x, y, 11 + state.levelIndex);
        if (r < 0.45) continue;
        const cx = L.ox + (x + 0.5) * L.cell;
        const cy = L.oy + (y + 0.5) * L.cell + Math.sin(t * 1.4 + r * 9) * 2;
        const wHalf = L.cell * (0.16 + r * 0.14);
        ctx.beginPath();
        ctx.moveTo(cx - wHalf, cy);
        ctx.quadraticCurveTo(cx - wHalf / 2, cy - L.cell * 0.09, cx, cy);
        ctx.quadraticCurveTo(cx + wHalf / 2, cy + L.cell * 0.09, cx + wHalf, cy);
        ctx.stroke();
      }
    }
    ctx.restore();
    return pal;
  }

  function drawCurrents(ctx, state, L, t) {
    for (const c of state.furnishings.currents) {
      if (!state.explored.has(c.y * state.chart.cols + c.x)) continue;
      const cx = L.ox + (c.x + 0.5) * L.cell;
      const cy = L.oy + (c.y + 0.5) * L.cell;
      const d = PS.DIRS[c.dir];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(d.y, d.x));
      ctx.strokeStyle = "rgba(234,246,239,0.9)";
      ctx.lineWidth = Math.max(2, L.cell * 0.07);
      ctx.lineCap = "round";
      for (let i = 0; i < 2; i++) {
        const slide = ((t * 0.9 + i * 0.5) % 1) * L.cell * 0.5 - L.cell * 0.25;
        ctx.globalAlpha = 0.95 - Math.abs(slide) / (L.cell * 0.5) * 0.55;
        ctx.beginPath();
        ctx.moveTo(slide - L.cell * 0.14, -L.cell * 0.17);
        ctx.lineTo(slide + L.cell * 0.1, 0);
        ctx.lineTo(slide - L.cell * 0.14, L.cell * 0.17);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawWhirlpools(ctx, state, L, t) {
    for (const w of state.furnishings.whirlpools) {
      if (!state.explored.has(w.y * state.chart.cols + w.x)) continue;
      const cx = L.ox + (w.x + 0.5) * L.cell;
      const cy = L.oy + (w.y + 0.5) * L.cell;
      ctx.save();
      ctx.translate(cx, cy);
      for (let ring = 0; ring < 3; ring++) {
        const r = L.cell * (0.13 + ring * 0.11);
        const start = t * (2.4 - ring * 0.5) + ring * 1.7;
        ctx.beginPath();
        ctx.arc(0, 0, r, start, start + Math.PI * 1.35);
        ctx.strokeStyle = ring === 0 ? "rgba(253,246,227,0.95)" : "rgba(234,246,239,0.65)";
        ctx.lineWidth = Math.max(2, L.cell * 0.06);
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(18,38,63,0.55)";
      ctx.beginPath();
      ctx.arc(0, 0, L.cell * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawWalls(ctx, state, L, pal) {
    const { chart } = state;
    ctx.save();
    ctx.lineCap = "round";
    /* Soft shadow pass, then the ink ridge itself. */
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass === 0 ? "rgba(10,24,42,0.30)" : pal.ink;
      ctx.lineWidth = pass === 0 ? L.cell * 0.30 : L.cell * 0.21;
      const off = pass === 0 ? L.cell * 0.045 : 0;
      ctx.beginPath();
      for (const cell of chart.cells) {
        const x0 = L.ox + cell.x * L.cell;
        const y0 = L.oy + cell.y * L.cell;
        const x1 = x0 + L.cell, y1 = y0 + L.cell;
        if (cell.walls[0]) { ctx.moveTo(x0, y0 + off); ctx.lineTo(x1, y0 + off); }
        if (cell.walls[3]) { ctx.moveTo(x0 + off, y0); ctx.lineTo(x0 + off, y1); }
        if (cell.y === chart.rows - 1 && cell.walls[2]) { ctx.moveTo(x0, y1 + off); ctx.lineTo(x1, y1 + off); }
        if (cell.x === chart.cols - 1 && cell.walls[1]) { ctx.moveTo(x1 + off, y0); ctx.lineTo(x1 + off, y1); }
      }
      ctx.stroke();
    }
    /* Pale crest line so ridges read as folded paper edges. */
    ctx.strokeStyle = "rgba(253,246,227,0.35)";
    ctx.lineWidth = Math.max(1.2, L.cell * 0.045);
    ctx.beginPath();
    for (const cell of chart.cells) {
      const x0 = L.ox + cell.x * L.cell;
      const y0 = L.oy + cell.y * L.cell;
      const x1 = x0 + L.cell, y1 = y0 + L.cell;
      if (cell.walls[0]) { ctx.moveTo(x0, y0 - L.cell * 0.055); ctx.lineTo(x1, y0 - L.cell * 0.055); }
      if (cell.walls[3]) { ctx.moveTo(x0 - L.cell * 0.055, y0); ctx.lineTo(x0 - L.cell * 0.055, y1); }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFog(ctx, state, L) {
    /* Unsailed water stays blank paper, with a torn edge. */
    ctx.save();
    for (let y = 0; y < state.chart.rows; y++) {
      for (let x = 0; x < state.chart.cols; x++) {
        if (state.explored.has(y * state.chart.cols + x)) continue;
        const px = L.ox + x * L.cell;
        const py = L.oy + y * L.cell;
        const shade = 0.92 + cellHash(x, y, 31) * 0.08;
        ctx.fillStyle = `rgba(${Math.round(243 * shade)},${Math.round(231 * shade)},${Math.round(198 * shade)},0.96)`;
        ctx.fillRect(px - 0.5, py - 0.5, L.cell + 1, L.cell + 1);
        if (cellHash(x, y, 47) > 0.86) {
          ctx.fillStyle = "rgba(29,53,87,0.16)";
          ctx.font = `${Math.max(9, L.cell * 0.34)}px Georgia, serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("?", px + L.cell / 2, py + L.cell / 2 + 1);
        }
      }
    }
    ctx.restore();
  }

  function drawCrane(ctx, cx, cy, s, t, phase) {
    const flap = Math.sin(t * 5 + phase) * 0.35;
    const bob = Math.sin(t * 2.2 + phase) * s * 0.06;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.shadowColor = "rgba(217,164,65,0.85)";
    ctx.shadowBlur = s * 0.55;
    /* Wings */
    ctx.fillStyle = "#f2c14e";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-s * 0.95, -s * (0.42 + flap));
    ctx.lineTo(-s * 0.28, s * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.95, -s * (0.42 + flap));
    ctx.lineTo(s * 0.28, s * 0.12);
    ctx.closePath();
    ctx.fill();
    /* Body and neck */
    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.16);
    ctx.lineTo(0, -s * 0.18);
    ctx.lineTo(s * 0.34, s * 0.16);
    ctx.lineTo(0, s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = s * 0.13;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s * 0.16, -s * 0.05);
    ctx.lineTo(s * 0.48, -s * 0.44);
    ctx.stroke();
    ctx.fillStyle = "#c93b2a";
    ctx.beginPath();
    ctx.arc(s * 0.5, -s * 0.47, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGate(ctx, state, L, t) {
    const g = state.furnishings.gate;
    const cx = L.ox + (g.x + 0.5) * L.cell;
    const cy = L.oy + (g.y + 0.5) * L.cell;
    const s = L.cell;
    const open = state.cranesCollected >= 3;
    ctx.save();
    ctx.translate(cx, cy);
    if (open) {
      const pulse = 0.55 + Math.sin(t * 3) * 0.2;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 1.15);
      glow.addColorStop(0, `rgba(255,233,168,${pulse})`);
      glow.addColorStop(1, "rgba(255,233,168,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, s * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    const red = open ? "#d64533" : "#9c4a3c";
    ctx.fillStyle = red;
    /* Pillars */
    ctx.fillRect(-s * 0.34, -s * 0.30, s * 0.13, s * 0.72);
    ctx.fillRect(s * 0.21, -s * 0.30, s * 0.13, s * 0.72);
    /* Curved top beam */
    ctx.beginPath();
    ctx.moveTo(-s * 0.52, -s * 0.38);
    ctx.quadraticCurveTo(0, -s * 0.52, s * 0.52, -s * 0.38);
    ctx.lineTo(s * 0.52, -s * 0.26);
    ctx.quadraticCurveTo(0, -s * 0.39, -s * 0.52, -s * 0.26);
    ctx.closePath();
    ctx.fill();
    /* Second beam */
    ctx.fillRect(-s * 0.42, -s * 0.13, s * 0.84, s * 0.1);
    ctx.fillRect(-s * 0.045, -s * 0.3, s * 0.09, s * 0.2);
    if (!open) {
      /* Crane pips: how many folds the gate still wants. */
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc((i - 1) * s * 0.24, s * 0.14, s * 0.085, 0, Math.PI * 2);
        ctx.fillStyle = i < state.cranesCollected ? "#f2c14e" : "rgba(253,246,227,0.35)";
        ctx.fill();
        ctx.strokeStyle = "rgba(18,38,63,0.6)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "#fdf6e3";
      ctx.font = `bold ${Math.max(10, s * 0.3)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("出", 0, s * 0.16);
    }
    ctx.restore();
  }

  function drawKoi(ctx, state, L, t) {
    for (const k of state.furnishings.koi) {
      const cellX = Math.round(k.px), cellY = Math.round(k.py);
      if (!state.explored.has(cellY * state.chart.cols + cellX)) continue;
      const cx = L.ox + (k.px + 0.5) * L.cell;
      const cy = L.oy + (k.py + 0.5) * L.cell;
      const s = L.cell;
      const wiggle = Math.sin(t * 9 + k.px * 2) * 0.22;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(k.heading + wiggle * 0.4);
      ctx.shadowColor = "rgba(10,24,42,0.4)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      /* Tail */
      ctx.fillStyle = "rgba(224,106,44,0.85)";
      ctx.beginPath();
      ctx.moveTo(-s * 0.26, 0);
      ctx.lineTo(-s * 0.52, -s * (0.2 + wiggle * 0.3));
      ctx.lineTo(-s * 0.44, 0);
      ctx.lineTo(-s * 0.52, s * (0.2 - wiggle * 0.3));
      ctx.closePath();
      ctx.fill();
      /* Body */
      const body = ctx.createLinearGradient(-s * 0.3, 0, s * 0.36, 0);
      body.addColorStop(0, "#e06a2c");
      body.addColorStop(0.6, "#f49b4a");
      body.addColorStop(1, "#ffd9a0");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.36, s * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      /* Ink spots and eye */
      ctx.fillStyle = "rgba(29,53,87,0.75)";
      ctx.beginPath(); ctx.ellipse(-s * 0.05, -s * 0.05, s * 0.1, s * 0.07, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.14, s * 0.06, s * 0.07, s * 0.05, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#12263f";
      ctx.beginPath(); ctx.arc(s * 0.24, -s * 0.06, s * 0.035, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.24, s * 0.06, s * 0.035, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawBoat(ctx, state, L, t) {
    const b = state.boat;
    const cx = L.ox + (b.px + 0.5) * L.cell;
    const cy = L.oy + (b.py + 0.5) * L.cell;
    const s = L.cell;
    const bob = Math.sin(t * 2.6) * s * 0.035;
    const tilt = Math.sin(t * 2.1) * 0.045;

    /* Wake ripples */
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const phase = (t * 0.7 + i / 3) % 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.22, s * (0.2 + phase * 0.42), s * (0.07 + phase * 0.15), 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253,246,227,${0.5 * (1 - phase)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(b.headingVisual + tilt);
    ctx.shadowColor = "rgba(10,24,42,0.45)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    /* Origami hull: folded triangles, vermilion stripe. */
    ctx.fillStyle = "#fdf8ea";
    ctx.beginPath();
    ctx.moveTo(s * 0.46, 0);
    ctx.lineTo(-s * 0.34, -s * 0.3);
    ctx.lineTo(-s * 0.18, 0);
    ctx.lineTo(-s * 0.34, s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e8dcc0";
    ctx.beginPath();
    ctx.moveTo(s * 0.46, 0);
    ctx.lineTo(-s * 0.18, 0);
    ctx.lineTo(-s * 0.34, s * 0.3);
    ctx.closePath();
    ctx.fill();
    /* Sail fold */
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(s * 0.12, 0);
    ctx.lineTo(-s * 0.16, -s * 0.34);
    ctx.lineTo(-s * 0.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c93b2a";
    ctx.beginPath();
    ctx.moveTo(s * 0.46, 0);
    ctx.lineTo(s * 0.18, -s * 0.09);
    ctx.lineTo(s * 0.18, s * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(29,53,87,0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(s * 0.46, 0);
    ctx.lineTo(-s * 0.18, 0);
    ctx.stroke();
    ctx.restore();

    /* Dash charge ring */
    if (state.dashCooldown > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - state.dashCooldown / state.dashCooldownMax));
      ctx.strokeStyle = "rgba(253,246,227,0.75)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles(ctx, state, L) {
    for (const p of state.particles) {
      const cx = L.ox + (p.x + 0.5) * L.cell;
      const cy = L.oy + (p.y + 0.5) * L.cell;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.translate(cx, cy);
      ctx.rotate(p.spin);
      const s = L.cell * p.size;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.7, s * 0.6);
      ctx.lineTo(-s * 0.7, s * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlannedCourse(ctx, state, L, t) {
    if (!state.course || state.course.length < 2) return;
    ctx.save();
    ctx.strokeStyle = "rgba(253,246,227,0.85)";
    ctx.lineWidth = Math.max(2, L.cell * 0.07);
    ctx.setLineDash([L.cell * 0.16, L.cell * 0.14]);
    ctx.lineDashOffset = -t * L.cell * 0.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(L.ox + (state.boat.px + 0.5) * L.cell, L.oy + (state.boat.py + 0.5) * L.cell);
    for (const p of state.course) {
      ctx.lineTo(L.ox + (p.x + 0.5) * L.cell, L.oy + (p.y + 0.5) * L.cell);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawStage(ctx, state, t) {
    const L = layout(state, ctx.canvas.width, ctx.canvas.height);
    state.layout = L;
    const pal = drawWater(ctx, state, L, t);
    drawWalls(ctx, state, L, pal);
    drawFog(ctx, state, L);
    /* Everything below is only drawn where the chart is inked in, so it
       sails above the fog edge instead of being clipped by it. */
    drawCurrents(ctx, state, L, t);
    drawWhirlpools(ctx, state, L, t);
    drawPlannedCourse(ctx, state, L, t);

    /* Harbour marker */
    const st = state.furnishings.start;
    ctx.save();
    ctx.fillStyle = "rgba(253,246,227,0.9)";
    ctx.font = `bold ${Math.max(10, L.cell * 0.34)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("港", L.ox + (st.x + 0.5) * L.cell, L.oy + (st.y + 0.5) * L.cell);
    ctx.restore();

    for (const crane of state.furnishings.cranes) {
      if (crane.taken) continue;
      if (!state.explored.has(crane.y * state.chart.cols + crane.x)) continue;
      drawCrane(ctx,
        L.ox + (crane.x + 0.5) * L.cell,
        L.oy + (crane.y + 0.5) * L.cell,
        L.cell * 0.42, t, crane.x * 1.7 + crane.y);
    }

    if (state.explored.has(state.furnishings.gate.y * state.chart.cols + state.furnishings.gate.x)) {
      drawGate(ctx, state, L, t);
    }
    drawKoi(ctx, state, L, t);
    /* The boat and its particles always sail above the paper fog edge. */
    drawParticles(ctx, state, L);
    drawBoat(ctx, state, L, t);

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(253,246,227,${Math.min(0.55, state.flash)})`;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  }

  function drawMinimap(ctx, state) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const { chart } = state;
    const pal = PALETTES[state.levelIndex % PALETTES.length];
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f1e4c4";
    ctx.fillRect(0, 0, w, h);
    const pad = 8;
    const cell = Math.min((w - pad * 2) / chart.cols, (h - pad * 2) / chart.rows);
    const ox = (w - cell * chart.cols) / 2;
    const oy = (h - cell * chart.rows) / 2;

    for (let y = 0; y < chart.rows; y++) {
      for (let x = 0; x < chart.cols; x++) {
        const seen = state.explored.has(y * chart.cols + x);
        ctx.fillStyle = seen ? pal.mid : "rgba(29,53,87,0.10)";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
    /* Inked walls only where the chart has been earned. */
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = Math.max(1, cell * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const c of chart.cells) {
      if (!state.explored.has(c.y * chart.cols + c.x)) continue;
      const x0 = ox + c.x * cell, y0 = oy + c.y * cell;
      const x1 = x0 + cell, y1 = y0 + cell;
      if (c.walls[0]) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
      if (c.walls[3]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
      if (c.y === chart.rows - 1 && c.walls[2]) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
      if (c.x === chart.cols - 1 && c.walls[1]) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
    }
    ctx.stroke();

    const dot = (p, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox + (p.x + 0.5) * cell, oy + (p.y + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const crane of state.furnishings.cranes) {
      if (!crane.taken && state.explored.has(crane.y * chart.cols + crane.x)) dot(crane, "#d9a441", Math.max(2.4, cell * 0.3));
    }
    const g = state.furnishings.gate;
    if (state.explored.has(g.y * chart.cols + g.x)) dot(g, "#c93b2a", Math.max(3, cell * 0.36));
    dot(state.furnishings.start, "#fdf6e3", Math.max(2.2, cell * 0.26));
    /* Boat: white hull with vermilion bow, ringed so it is findable. */
    const bx = ox + (state.boat.px + 0.5) * cell;
    const by = oy + (state.boat.py + 0.5) * cell;
    ctx.strokeStyle = "#c93b2a";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx, by, Math.max(4.5, cell * 0.52), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(bx, by, Math.max(2.6, cell * 0.3), 0, Math.PI * 2); ctx.fill();
  }

  PS.render = { drawStage, drawMinimap, layout, PALETTES };
})(window.PaperSea);
