"use strict";
/* The Paper Sea — seeded randomness and chart (maze) generation.
   Everything about a chart is folded from one seed, so a shared seed
   always unfolds into the same sea. No network, no libraries. */

window.PaperSea = window.PaperSea || {};

(function (PS) {
  /* ---- deterministic PRNG (mulberry32 over a string hash) ---- */
  function hashSeed(text) {
    let h = 2166136261 >>> 0;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seedText) {
    let a = hashSeed(seedText) || 1;
    function next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next,
      int(n) { return Math.floor(next() * n); },
      range(lo, hi) { return lo + next() * (hi - lo); },
      pick(list) { return list[Math.floor(next() * list.length)]; },
      shuffle(list) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
        }
        return out;
      },
    };
  }

  const DIRS = [
    { x: 0, y: -1, name: "north" },
    { x: 1, y: 0, name: "east" },
    { x: 0, y: 1, name: "south" },
    { x: -1, y: 0, name: "west" },
  ];

  /* A chart is a grid of cells; each cell knows its four walls.
     walls[i] is [north, east, south, west] booleans. */
  function generateChart(seedText, cols, rows, braidChance) {
    const rng = makeRng(seedText);
    const cells = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        cells.push({ x, y, walls: [true, true, true, true], visited: false });
      }
    }
    const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];

    /* Recursive backtracker, iterative so big charts cannot blow the stack. */
    const stack = [at(0, rows - 1)];
    stack[0].visited = true;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const options = [];
      for (let d = 0; d < 4; d++) {
        const n = at(cur.x + DIRS[d].x, cur.y + DIRS[d].y);
        if (n && !n.visited) options.push({ d, n });
      }
      if (!options.length) { stack.pop(); continue; }
      const { d, n } = options[rng.int(options.length)];
      cur.walls[d] = false;
      n.walls[(d + 2) % 4] = false;
      n.visited = true;
      stack.push(n);
    }

    /* Braiding: knock through a few extra walls so the sea has loops
       to escape a koi through, instead of only dead ends. */
    for (const cell of cells) {
      if (rng.next() > braidChance) continue;
      const closed = [];
      for (let d = 0; d < 4; d++) {
        const n = at(cell.x + DIRS[d].x, cell.y + DIRS[d].y);
        if (n && cell.walls[d]) closed.push({ d, n });
      }
      if (!closed.length) continue;
      const { d, n } = closed[rng.int(closed.length)];
      cell.walls[d] = false;
      n.walls[(d + 2) % 4] = false;
    }

    return { cols, rows, cells, at, rng };
  }

  /* Breadth-first distances / path over open water. */
  function bfs(chart, from) {
    const dist = new Map();
    const prev = new Map();
    const key = (x, y) => y * chart.cols + x;
    const queue = [{ x: from.x, y: from.y }];
    dist.set(key(from.x, from.y), 0);
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head];
      const cell = chart.at(cur.x, cur.y);
      for (let d = 0; d < 4; d++) {
        if (cell.walls[d]) continue;
        const nx = cur.x + DIRS[d].x, ny = cur.y + DIRS[d].y;
        if (!chart.at(nx, ny) || dist.has(key(nx, ny))) continue;
        dist.set(key(nx, ny), dist.get(key(cur.x, cur.y)) + 1);
        prev.set(key(nx, ny), cur);
        queue.push({ x: nx, y: ny });
      }
    }
    return { dist, prev, key };
  }

  function pathTo(chart, from, to) {
    const { prev, key } = bfs(chart, from);
    if (!prev.has(key(to.x, to.y)) && !(from.x === to.x && from.y === to.y)) return null;
    const path = [];
    let cur = { x: to.x, y: to.y };
    while (!(cur.x === from.x && cur.y === from.y)) {
      path.push(cur);
      cur = prev.get(key(cur.x, cur.y));
      if (!cur) return null;
    }
    path.reverse();
    return path;
  }

  /* Place the furniture of a chart: start harbour, vermilion gate,
     three cranes far from home and from each other, currents,
     a whirlpool pair, and koi patrol routes. */
  function furnish(chart, level) {
    const { cols, rows, rng } = chart;
    const start = { x: 0, y: rows - 1 };
    const fromStart = bfs(chart, start);
    const ranked = chart.cells
      .map((c) => ({ x: c.x, y: c.y, d: fromStart.dist.get(fromStart.key(c.x, c.y)) || 0 }))
      .sort((a, b) => b.d - a.d);

    /* The gate stands at the far end of the longest crossing. */
    const gate = { x: ranked[0].x, y: ranked[0].y };
    const solution = pathTo(chart, start, gate) || [];

    const taken = new Set([start.y * cols + start.x, gate.y * cols + gate.x]);
    const claim = (p) => taken.add(p.y * cols + p.x);
    const free = (p) => !taken.has(p.y * cols + p.x);

    /* Cranes: prefer deep water, spread apart, at least one off the
       direct route so the crossing rewards exploring. */
    const onRoute = new Set(solution.map((p) => p.y * cols + p.x));
    const cranePool = ranked.filter((p) => p.d >= Math.floor(ranked[0].d * 0.35) && free(p));
    const cranes = [];
    const shuffledPool = rng.shuffle(cranePool);
    shuffledPool.sort((a, b) => (onRoute.has(a.y * cols + a.x) ? 1 : 0) - (onRoute.has(b.y * cols + b.x) ? 1 : 0));
    for (const p of shuffledPool) {
      if (cranes.length >= 3) break;
      if (cranes.some((c) => Math.abs(c.x - p.x) + Math.abs(c.y - p.y) < 5)) continue;
      cranes.push({ x: p.x, y: p.y, taken: false });
      claim(p);
    }
    while (cranes.length < 3) {
      const p = ranked.find((q) => free(q));
      cranes.push({ x: p.x, y: p.y, taken: false });
      claim(p);
    }

    /* Currents sit on through-channels and push along an open direction. */
    const currents = [];
    const channelCells = rng.shuffle(chart.cells.filter((c) => {
      const open = c.walls.filter((w) => !w).length;
      return open === 2 && free(c) && !(c.x === start.x && c.y === start.y);
    }));
    for (const c of channelCells) {
      if (currents.length >= level.currents) break;
      const openDirs = [0, 1, 2, 3].filter((d) => !c.walls[d]);
      currents.push({ x: c.x, y: c.y, dir: rng.pick(openDirs) });
      claim(c);
    }

    /* One whirlpool pair, far apart. */
    const whirlpools = [];
    if (level.whirlpools) {
      const pool = rng.shuffle(ranked.filter((p) => p.d > 6 && free(p)));
      if (pool.length > 1) {
        const a = pool[0];
        const b = pool.find((p) => Math.abs(p.x - a.x) + Math.abs(p.y - a.y) > Math.floor(cols * 0.7)) || pool[1];
        whirlpools.push({ x: a.x, y: a.y }, { x: b.x, y: b.y });
        claim(a); claim(b);
      }
    }

    /* Koi patrol between two distant points along real water. */
    const koi = [];
    for (let i = 0; i < level.koi; i++) {
      const pool = ranked.filter((p) => p.d > 8);
      const a = pool[rng.int(Math.max(1, Math.floor(pool.length / 2)))];
      const fromA = bfs(chart, a);
      const far = chart.cells
        .map((c) => ({ x: c.x, y: c.y, d: fromA.dist.get(fromA.key(c.x, c.y)) || 0 }))
        .sort((p, q) => q.d - p.d);
      const b = far[rng.int(Math.max(1, Math.floor(far.length / 4)))];
      const route = pathTo(chart, a, b) || [a];
      koi.push({
        route: [{ x: a.x, y: a.y }].concat(route),
        index: rng.int(route.length + 1),
        step: 1,
        speed: level.koiSpeed * rng.range(0.85, 1.15),
        px: a.x, py: a.y, heading: 0,
      });
    }

    return { start, gate, cranes, currents, whirlpools, koi, solutionLength: solution.length };
  }

  PS.makeRng = makeRng;
  PS.hashSeed = hashSeed;
  PS.DIRS = DIRS;
  PS.generateChart = generateChart;
  PS.furnish = furnish;
  PS.pathTo = pathTo;
  PS.bfs = bfs;
})(window.PaperSea);
