import { LEVELS } from "./levels.js";

const STORAGE_KEY = "trazo_progress_v1";
const SVG_NS = "http://www.w3.org/2000/svg";

// Pentatonic C major scale (warm, calm tones as stroke advances)
const SCALE_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5,
];

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playStep(stepIndex) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freq = SCALE_HZ[stepIndex % SCALE_HZ.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playUndo() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playBlocked() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playWin() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [392.0, 493.88, 587.33, 783.99];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.065, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
}

function keyOf(x, y) {
  return `${x},${y}`;
}

function edgeKey(a, b) {
  const k1 = keyOf(a[0], a[1]);
  const k2 = keyOf(b[0], b[1]);
  return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Procedural Zen Mode puzzle generator (fast randomized Hamiltonian path
 * on a 5x5 grid with guaranteed solution).
 */
function generateZenLevel(zenCount) {
  const cols = 5;
  const rows = 5;
  const numHoles = 3;

  for (let attempt = 0; attempt < 200; attempt++) {
    const all = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) all.push([x, y]);
    }
    // Shuffle
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    const holes = all.slice(0, numHoles);
    const holeSet = new Set(holes.map(([x, y]) => keyOf(x, y)));
    const active = all.slice(numHoles);
    const activeSet = new Set(active.map(([x, y]) => keyOf(x, y)));

    const adj = new Map();
    for (const [x, y] of active) {
      const nbs = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (activeSet.has(keyOf(nx, ny))) nbs.push([nx, ny]);
      }
      adj.set(keyOf(x, y), nbs);
    }

    const start = active[0];
    const visited = new Set([keyOf(start[0], start[1])]);
    const path = [start];
    let steps = 0;
    let found = null;

    const dfs = (curr) => {
      steps++;
      if (steps > 600 || found) return;
      if (path.length === active.length) {
        found = path.map((p) => [...p]);
        return;
      }
      const cands = adj
        .get(keyOf(curr[0], curr[1]))
        .filter(([nx, ny]) => !visited.has(keyOf(nx, ny)));

      // Warnsdorff + random tiebreak
      cands.sort((a, b) => {
        const da = adj.get(keyOf(a[0], a[1])).filter(([x, y]) => !visited.has(keyOf(x, y))).length;
        const db = adj.get(keyOf(b[0], b[1])).filter(([x, y]) => !visited.has(keyOf(x, y))).length;
        return da - db || (Math.random() - 0.5);
      });

      for (const nxt of cands) {
        const k = keyOf(nxt[0], nxt[1]);
        visited.add(k);
        path.push(nxt);
        dfs(nxt);
        if (found) return;
        path.pop();
        visited.delete(k);
      }
    };

    dfs(start);
    if (!found) continue;

    // Pick 2 unused orthogonal edges as walls
    const usedEdges = new Set();
    for (let i = 0; i < found.length - 1; i++) {
      usedEdges.add(edgeKey(found[i], found[i + 1]));
    }
    const unused = [];
    for (const [x, y] of active) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const nb = [x + dx, y + dy];
        if (!holeSet.has(keyOf(nb[0], nb[1])) && activeSet.has(keyOf(nb[0], nb[1]))) {
          if (!usedEdges.has(edgeKey([x, y], nb))) unused.push([[x, y], nb]);
        }
      }
    }
    const walls = [];
    for (let i = 0; i < Math.min(2, unused.length); i++) {
      const pick = Math.floor(Math.random() * unused.length);
      walls.push(unused.splice(pick, 1)[0]);
    }

    return {
      id: `Z${zenCount}`,
      name: `Zen #${zenCount}`,
      cols,
      rows,
      start: found[0],
      end: found[found.length - 1],
      holes,
      walls,
      note: "Tablero generado al azar con solución verificada.",
      solution: found,
      isZen: true,
    };
  }
  return LEVELS[0];
}

class TrazoGame {
  constructor() {
    this.sound = new SoundEngine();
    this.completed = new Set();
    this.currentIndex = 0;
    this.currentLevel = LEVELS[0];
    this.zenCounter = 0;

    this.path = [];
    this.solved = false;
    this.isDragging = false;
    this.activePointerId = null;
    this.hintTarget = null;
    this.geometry = null;

    this.el = {
      boardFrame: document.querySelector(".board-frame"),
      boardSvg: document.getElementById("board-svg"),
      levelNumber: document.getElementById("level-number"),
      levelName: document.getElementById("level-name"),
      levelNote: document.getElementById("level-note"),
      dotCounter: document.getElementById("dot-counter"),
      progressFill: document.getElementById("progress-fill"),
      winOverlay: document.getElementById("win-overlay"),
      winKicker: document.getElementById("win-kicker"),
      winTitle: document.getElementById("win-title"),
      btnNext: document.getElementById("btn-next"),
      btnReplay: document.getElementById("btn-replay"),
      btnPrev: document.getElementById("btn-prev"),
      btnNextNav: document.getElementById("btn-next-nav"),
      btnUndo: document.getElementById("btn-undo"),
      btnReset: document.getElementById("btn-reset"),
      btnHint: document.getElementById("btn-hint"),
      btnLevels: document.getElementById("btn-levels"),
      btnCloseLevels: document.getElementById("btn-close-levels"),
      btnZen: document.getElementById("btn-zen"),
      levelsModal: document.getElementById("levels-modal"),
      levelsGrid: document.getElementById("levels-grid"),
      levelsSummary: document.getElementById("levels-summary"),
      btnSound: document.getElementById("btn-sound"),
      iconSoundOn: document.getElementById("icon-sound-on"),
      iconSoundOff: document.getElementById("icon-sound-off"),
      btnTheme: document.getElementById("btn-theme"),
      iconMoon: document.getElementById("icon-moon"),
      iconSun: document.getElementById("icon-sun"),
    };

    this.loadState();
    this.bindEvents();
    this.loadLevel(this.currentIndex);
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.completed)) {
        saved.completed.forEach((id) => this.completed.add(id));
      }
      if (typeof saved.currentIndex === "number" && saved.currentIndex >= 0 && saved.currentIndex < LEVELS.length) {
        this.currentIndex = saved.currentIndex;
      }
      if (typeof saved.sound === "boolean") {
        this.sound.enabled = saved.sound;
        this.syncSoundIcon();
      }
      if (saved.theme === "dark" || saved.theme === "light") {
        this.applyTheme(saved.theme);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          completed: Array.from(this.completed),
          currentIndex: this.currentIndex,
          sound: this.sound.enabled,
          theme: document.documentElement.getAttribute("data-theme") || "light",
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  applyTheme(theme) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
      this.el.iconMoon.classList.add("hidden");
      this.el.iconSun.classList.remove("hidden");
    } else {
      document.documentElement.removeAttribute("data-theme");
      this.el.iconMoon.classList.remove("hidden");
      this.el.iconSun.classList.add("hidden");
    }
  }

  syncSoundIcon() {
    this.el.btnSound.setAttribute("aria-pressed", String(this.sound.enabled));
    this.el.iconSoundOn.classList.toggle("hidden", !this.sound.enabled);
    this.el.iconSoundOff.classList.toggle("hidden", this.sound.enabled);
  }

  bindEvents() {
    const svg = this.el.boardSvg;

    svg.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    window.addEventListener("pointermove", (e) => this.onPointerMove(e));
    window.addEventListener("pointerup", (e) => this.onPointerUp(e));
    window.addEventListener("pointercancel", (e) => this.onPointerUp(e));

    this.el.btnUndo.addEventListener("click", () => this.undoStep());
    this.el.btnReset.addEventListener("click", () => this.resetLevel());
    this.el.btnHint.addEventListener("click", () => this.applyHint());

    this.el.btnPrev.addEventListener("click", () => {
      if (this.currentLevel.isZen) {
        this.loadLevel(this.currentIndex);
      } else if (this.currentIndex > 0) {
        this.loadLevel(this.currentIndex - 1);
      }
    });

    this.el.btnNextNav.addEventListener("click", () => {
      if (this.currentLevel.isZen) {
        this.startZenLevel();
      } else if (this.currentIndex < LEVELS.length - 1) {
        this.loadLevel(this.currentIndex + 1);
      }
    });

    this.el.btnReplay.addEventListener("click", () => this.resetLevel());
    this.el.btnNext.addEventListener("click", () => {
      if (this.currentLevel.isZen) {
        this.startZenLevel();
      } else if (this.currentIndex < LEVELS.length - 1) {
        this.loadLevel(this.currentIndex + 1);
      } else {
        this.startZenLevel();
      }
    });

    this.el.btnLevels.addEventListener("click", () => this.openLevelsModal());
    this.el.btnCloseLevels.addEventListener("click", () => this.closeLevelsModal());
    this.el.levelsModal.addEventListener("click", (e) => {
      if (e.target === this.el.levelsModal) this.closeLevelsModal();
    });
    this.el.btnZen.addEventListener("click", () => {
      this.closeLevelsModal();
      this.startZenLevel();
    });

    this.el.btnSound.addEventListener("click", () => {
      this.sound.enabled = !this.sound.enabled;
      this.syncSoundIcon();
      if (this.sound.enabled) this.sound.playStep(0);
      this.saveState();
    });

    this.el.btnTheme.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      this.applyTheme(isDark ? "light" : "dark");
      this.saveState();
    });

    window.addEventListener("keydown", (e) => this.onKeyDown(e));
  }

  onKeyDown(e) {
    if (!this.el.levelsModal.classList.contains("hidden")) {
      if (e.key === "Escape") this.closeLevelsModal();
      return;
    }

    const dirs = {
      ArrowUp: [0, -1],
      w: [0, -1],
      W: [0, -1],
      ArrowDown: [0, 1],
      s: [0, 1],
      S: [0, 1],
      ArrowLeft: [-1, 0],
      a: [-1, 0],
      A: [-1, 0],
      ArrowRight: [1, 0],
      d: [1, 0],
      D: [1, 0],
    };

    if (dirs[e.key]) {
      e.preventDefault();
      if (this.solved) return;
      const [hx, hy] = this.path[this.path.length - 1];
      const [dx, dy] = dirs[e.key];
      this.tryMoveTo(hx + dx, hy + dy);
      return;
    }

    if (e.key === "z" || e.key === "Z" || e.key === "Backspace") {
      e.preventDefault();
      this.undoStep();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      this.resetLevel();
    } else if (e.key === "h" || e.key === "H") {
      e.preventDefault();
      this.applyHint();
    } else if (e.key === "[") {
      if (this.currentIndex > 0) this.loadLevel(this.currentIndex - 1);
    } else if (e.key === "]") {
      if (this.currentIndex < LEVELS.length - 1) this.loadLevel(this.currentIndex + 1);
    } else if (e.key === "Enter" && this.solved) {
      this.el.btnNext.click();
    }
  }

  startZenLevel() {
    this.zenCounter += 1;
    const lv = generateZenLevel(this.zenCounter);
    this.loadLevelObject(lv);
  }

  loadLevel(index) {
    this.currentIndex = index;
    this.loadLevelObject(LEVELS[index]);
    this.saveState();
  }

  loadLevelObject(level) {
    this.currentLevel = level;
    this.holeSet = new Set(level.holes.map(([x, y]) => keyOf(x, y)));
    this.wallSet = new Set(level.walls.map(([a, b]) => edgeKey(a, b)));
    this.activeCount = level.cols * level.rows - level.holes.length;

    this.path = [[...level.start]];
    this.solved = false;
    this.isDragging = false;
    this.activePointerId = null;
    this.hintTarget = null;

    this.el.levelNumber.textContent = level.isZen
      ? level.id
      : String(level.id).padStart(2, "0");
    this.el.levelName.textContent = level.name;
    this.el.levelNote.textContent = level.note || "";
    this.el.winOverlay.classList.add("hidden");
    this.el.boardFrame.classList.remove("is-solved");

    this.el.btnPrev.disabled = !level.isZen && this.currentIndex === 0;
    this.el.btnNextNav.disabled = !level.isZen && this.currentIndex === LEVELS.length - 1;

    this.buildBoardSvg();
    this.renderPath();
  }

  isActiveCell(x, y) {
    const lv = this.currentLevel;
    return (
      x >= 0 &&
      x < lv.cols &&
      y >= 0 &&
      y < lv.rows &&
      !this.holeSet.has(keyOf(x, y))
    );
  }

  canStep(from, to) {
    const [x1, y1] = from;
    const [x2, y2] = to;
    if (!this.isActiveCell(x2, y2)) return false;
    const manhattan = Math.abs(x1 - x2) + Math.abs(y1 - y2);
    if (manhattan !== 1) return false;
    if (this.wallSet.has(edgeKey(from, to))) return false;
    return true;
  }

  buildBoardSvg() {
    const lv = this.currentLevel;
    const svg = this.el.boardSvg;
    svg.innerHTML = "";

    const viewSize = 400;
    const pad = 44;
    const maxDim = Math.max(lv.cols, lv.rows);
    const step = maxDim > 1 ? (viewSize - pad * 2) / (maxDim - 1) : 0;
    const boardW = (lv.cols - 1) * step;
    const boardH = (lv.rows - 1) * step;
    const offsetX = (viewSize - boardW) / 2;
    const offsetY = (viewSize - boardH) / 2;

    const dotRadius = Math.max(8, Math.min(13.5, step * 0.165));
    const strokeWidth = Math.max(8, Math.min(13, dotRadius * 1.05));

    this.geometry = {
      viewSize,
      step,
      offsetX,
      offsetY,
      dotRadius,
      strokeWidth,
      toXY: (x, y) => [offsetX + x * step, offsetY + y * step],
    };

    svg.setAttribute("viewBox", `0 0 ${viewSize} ${viewSize}`);

    // 1. Subtle adjacency guide lines (only passable edges)
    const guideGroup = svgEl("g", { class: "layer-guides" });
    for (let y = 0; y < lv.rows; y++) {
      for (let x = 0; x < lv.cols; x++) {
        if (!this.isActiveCell(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (!this.isActiveCell(nx, ny)) continue;
          if (this.wallSet.has(edgeKey([x, y], [nx, ny]))) continue;
          const [x1, y1] = this.geometry.toXY(x, y);
          const [x2, y2] = this.geometry.toXY(nx, ny);
          guideGroup.appendChild(
            svgEl("line", {
              x1,
              y1,
              x2,
              y2,
              class: "board-edge-guide",
            })
          );
        }
      }
    }
    svg.appendChild(guideGroup);

    // 2. Walls (barriers perpendicular to blocked edge)
    const wallGroup = svgEl("g", { class: "layer-walls" });
    const wallHalfLen = Math.max(10, step * 0.22);
    for (const [a, b] of lv.walls) {
      const [x1, y1] = this.geometry.toXY(a[0], a[1]);
      const [x2, y2] = this.geometry.toXY(b[0], b[1]);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const isHorizontalEdge = a[1] === b[1];
      const wx1 = isHorizontalEdge ? mx : mx - wallHalfLen;
      const wy1 = isHorizontalEdge ? my - wallHalfLen : my;
      const wx2 = isHorizontalEdge ? mx : mx + wallHalfLen;
      const wy2 = isHorizontalEdge ? my + wallHalfLen : my;

      wallGroup.appendChild(
        svgEl("line", {
          x1: wx1,
          y1: wy1,
          x2: wx2,
          y2: wy2,
          class: "board-wall",
        })
      );
    }
    svg.appendChild(wallGroup);

    // 3. Rubber preview line + Main path polyline
    this.rubberEl = svgEl("line", {
      class: "board-rubber hidden",
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
    });
    svg.appendChild(this.rubberEl);

    this.pathEl = svgEl("polyline", {
      class: "board-path",
      points: "",
      "stroke-width": strokeWidth,
    });
    svg.appendChild(this.pathEl);

    // 4. Dots layer
    const dotsGroup = svgEl("g", { class: "layer-dots" });
    this.dotNodes = new Map();

    for (let y = 0; y < lv.rows; y++) {
      for (let x = 0; x < lv.cols; x++) {
        if (!this.isActiveCell(x, y)) continue;
        const [cx, cy] = this.geometry.toXY(x, y);
        const k = keyOf(x, y);
        const isStart = x === lv.start[0] && y === lv.start[1];
        const isEnd = lv.end && x === lv.end[0] && y === lv.end[1];

        const g = svgEl("g", {
          class: "dot-group",
          "data-x": x,
          "data-y": y,
        });

        // Head pulse ring (shown only when dot is active head)
        const pulse = svgEl("circle", {
          cx,
          cy,
          r: dotRadius * 1.9,
          class: "dot-head-pulse hidden",
        });
        g.appendChild(pulse);

        // Hint ring
        const hintRing = svgEl("circle", {
          cx,
          cy,
          r: dotRadius * 1.45,
          class: "dot-hint-ring hidden",
        });
        g.appendChild(hintRing);

        // Start indicator ring
        if (isStart) {
          g.appendChild(
            svgEl("circle", {
              cx,
              cy,
              r: dotRadius * 1.65,
              class: "dot-start-ring",
            })
          );
        }

        // End target indicator ring
        if (isEnd) {
          g.appendChild(
            svgEl("circle", {
              cx,
              cy,
              r: dotRadius * 1.75,
              class: "dot-end-outer",
            })
          );
        }

        // Core dot
        const core = svgEl("circle", {
          cx,
          cy,
          r: dotRadius,
          class: "dot-core",
        });
        g.appendChild(core);

        // Generous invisible hit zone
        const hit = svgEl("circle", {
          cx,
          cy,
          r: Math.max(dotRadius * 2.1, step * 0.42),
          class: "dot-hit",
        });
        g.appendChild(hit);

        dotsGroup.appendChild(g);
        this.dotNodes.set(k, { g, core, pulse, hintRing, x, y, cx, cy });
      }
    }
    svg.appendChild(dotsGroup);
  }

  renderPath() {
    const lv = this.currentLevel;
    const pts = this.path
      .map(([x, y]) => {
        const [cx, cy] = this.geometry.toXY(x, y);
        return `${cx.toFixed(1)},${cy.toFixed(1)}`;
      })
      .join(" ");

    this.pathEl.setAttribute("points", pts);
    this.pathEl.classList.toggle("is-solved", this.solved);

    const visitedSet = new Set(this.path.map(([x, y]) => keyOf(x, y)));
    const head = this.path[this.path.length - 1];
    const headKey = keyOf(head[0], head[1]);
    const hintKey = this.hintTarget ? keyOf(this.hintTarget[0], this.hintTarget[1]) : null;

    for (const [k, node] of this.dotNodes.entries()) {
      const visited = visitedSet.has(k);
      const isHead = k === headKey;
      const isHint = k === hintKey && !visited;

      node.g.classList.toggle("is-visited", visited);
      node.g.classList.toggle("is-solved", this.solved && visited);
      node.pulse.classList.toggle("hidden", !isHead || this.solved);
      node.hintRing.classList.toggle("hidden", !isHint);
    }

    const ratio = (this.path.length / this.activeCount) * 100;
    this.el.progressFill.style.width = `${ratio}%`;
    this.el.progressFill.classList.toggle("is-solved", this.solved);

    this.el.dotCounter.textContent = `${this.path.length} / ${this.activeCount}`;
    this.el.btnUndo.disabled = this.path.length <= 1 || this.solved;
    this.el.btnReset.disabled = this.path.length <= 1 && !this.solved;
    this.el.btnHint.disabled = this.solved;

    // Gentle contextual feedback if player reaches end dot too early
    if (
      !this.solved &&
      lv.end &&
      head[0] === lv.end[0] &&
      head[1] === lv.end[1] &&
      this.path.length < this.activeCount
    ) {
      this.el.levelNote.textContent = "Aún quedan puntos sin conectar antes de llegar al destino.";
    } else if (!this.solved && this.path.length === this.activeCount && lv.end) {
      this.el.levelNote.textContent = "Todos los puntos unidos, pero debes terminar en el anillo objetivo.";
    } else {
      this.el.levelNote.textContent = lv.note || "";
    }
  }

  clientToSvgPoint(clientX, clientY) {
    const svg = this.el.boardSvg;
    const rect = svg.getBoundingClientRect();
    const scaleX = this.geometry.viewSize / rect.width;
    const scaleY = this.geometry.viewSize / rect.height;
    return [
      (clientX - rect.left) * scaleX,
      (clientY - rect.top) * scaleY,
    ];
  }

  findDotAtSvgPoint(sx, sy, radiusMultiplier = 1) {
    const threshold = Math.max(this.geometry.dotRadius * 2.2, this.geometry.step * 0.42) * radiusMultiplier;
    let best = null;
    let bestDist = threshold;
    for (const node of this.dotNodes.values()) {
      const dist = Math.hypot(sx - node.cx, sy - node.cy);
      if (dist < bestDist) {
        bestDist = dist;
        best = node;
      }
    }
    return best;
  }

  onPointerDown(e) {
    if (this.solved) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;

    const [sx, sy] = this.clientToSvgPoint(e.clientX, e.clientY);
    const dot = this.findDotAtSvgPoint(sx, sy, 1.05);
    if (!dot) return;

    const head = this.path[this.path.length - 1];
    const idxInPath = this.path.findIndex(([x, y]) => x === dot.x && y === dot.y);

    if (dot.x === head[0] && dot.y === head[1]) {
      // Begin dragging from current head
      this.isDragging = true;
      this.activePointerId = e.pointerId;
      this.updateRubberLine(sx, sy);
    } else if (idxInPath !== -1) {
      // Clicked on an already-visited dot: rewind to it and start dragging from there
      this.path = this.path.slice(0, idxInPath + 1);
      this.hintTarget = null;
      this.sound.playUndo();
      this.renderPath();
      this.isDragging = true;
      this.activePointerId = e.pointerId;
      this.updateRubberLine(sx, sy);
    } else {
      // Clicked an unvisited adjacent dot: step onto it and allow continued drag
      const moved = this.tryMoveTo(dot.x, dot.y);
      if (moved && !this.solved) {
        this.isDragging = true;
        this.activePointerId = e.pointerId;
      }
    }
  }

  onPointerMove(e) {
    if (!this.isDragging || this.solved) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    const [sx, sy] = this.clientToSvgPoint(e.clientX, e.clientY);
    this.updateRubberLine(sx, sy);

    const dot = this.findDotAtSvgPoint(sx, sy, 0.92);
    if (!dot) return;

    const head = this.path[this.path.length - 1];
    if (dot.x === head[0] && dot.y === head[1]) return;

    // Smart drag backtrack onto immediate previous dot
    if (this.path.length >= 2) {
      const prev = this.path[this.path.length - 2];
      if (dot.x === prev[0] && dot.y === prev[1]) {
        this.path.pop();
        this.hintTarget = null;
        this.sound.playUndo();
        this.renderPath();
        this.updateRubberLine(sx, sy);
        return;
      }
    }

    // Try stepping to adjacent dot (or interpolating if dragged fast along a straight line)
    if (this.tryMoveTo(dot.x, dot.y, true)) {
      this.updateRubberLine(sx, sy);
    }
  }

  onPointerUp(e) {
    if (!this.isDragging) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
    this.hideRubberLine();
  }

  updateRubberLine(sx, sy) {
    if (!this.rubberEl || this.solved) return;
    const head = this.path[this.path.length - 1];
    const [hx, hy] = this.geometry.toXY(head[0], head[1]);
    const dx = sx - hx;
    const dy = sy - hy;
    const dist = Math.hypot(dx, dy);
    const maxLen = this.geometry.step * 0.85;
    const scale = dist > maxLen ? maxLen / dist : 1;

    this.rubberEl.setAttribute("x1", hx);
    this.rubberEl.setAttribute("y1", hy);
    this.rubberEl.setAttribute("x2", hx + dx * scale);
    this.rubberEl.setAttribute("y2", hy + dy * scale);
    this.rubberEl.classList.remove("hidden");
  }

  hideRubberLine() {
    if (this.rubberEl) this.rubberEl.classList.add("hidden");
  }

  tryMoveTo(tx, ty, silentBlocked = false) {
    if (this.solved) return false;
    const head = this.path[this.path.length - 1];

    // Check if target is the immediate previous dot (for keyboard backtrack)
    if (this.path.length >= 2) {
      const prev = this.path[this.path.length - 2];
      if (tx === prev[0] && ty === prev[1]) {
        this.undoStep();
        return true;
      }
    }

    const isAdjacent = Math.abs(head[0] - tx) + Math.abs(head[1] - ty) === 1;
    if (!isAdjacent) return false;

    const alreadyVisited = this.path.some(([x, y]) => x === tx && y === ty);
    if (alreadyVisited) return false;

    if (!this.canStep(head, [tx, ty])) {
      if (!silentBlocked && this.isActiveCell(tx, ty)) {
        this.sound.playBlocked();
        this.shakeBoard();
      }
      return false;
    }

    this.path.push([tx, ty]);
    this.hintTarget = null;
    this.sound.playStep(this.path.length - 1);
    this.checkWin();
    this.renderPath();
    return true;
  }

  shakeBoard() {
    this.el.boardFrame.classList.remove("shake");
    void this.el.boardFrame.offsetWidth;
    this.el.boardFrame.classList.add("shake");
  }

  undoStep() {
    if (this.path.length <= 1 || this.solved) return;
    this.path.pop();
    this.hintTarget = null;
    this.sound.playUndo();
    this.renderPath();
  }

  resetLevel() {
    this.path = [[...this.currentLevel.start]];
    this.solved = false;
    this.isDragging = false;
    this.hintTarget = null;
    this.hideRubberLine();
    this.el.winOverlay.classList.add("hidden");
    this.el.boardFrame.classList.remove("is-solved");
    this.sound.playUndo();
    this.renderPath();
  }

  applyHint() {
    if (this.solved) return;
    const sol = this.currentLevel.solution;
    if (!sol || sol.length === 0) return;

    // Find longest prefix of current path matching solution
    let matchLen = 0;
    for (let i = 0; i < Math.min(this.path.length, sol.length); i++) {
      if (this.path[i][0] === sol[i][0] && this.path[i][1] === sol[i][1]) {
        matchLen = i + 1;
      } else {
        break;
      }
    }

    if (matchLen < this.path.length) {
      // Rewind back to the verified prefix before advancing
      this.path = this.path.slice(0, Math.max(1, matchLen));
    }

    if (this.path.length < sol.length) {
      const nextStep = sol[this.path.length];
      this.path.push([...nextStep]);
      this.hintTarget = this.path.length < sol.length ? sol[this.path.length] : null;
      this.sound.playStep(this.path.length - 1);
      this.checkWin();
      this.renderPath();
    }
  }

  checkWin() {
    const lv = this.currentLevel;
    if (this.path.length !== this.activeCount) return;

    const head = this.path[this.path.length - 1];
    if (lv.end && (head[0] !== lv.end[0] || head[1] !== lv.end[1])) {
      return;
    }

    this.solved = true;
    this.isDragging = false;
    this.hideRubberLine();
    this.el.boardFrame.classList.add("is-solved");
    this.sound.playWin();

    if (!lv.isZen) {
      this.completed.add(lv.id);
      this.saveState();
    }

    setTimeout(() => {
      if (!this.solved) return;
      const isLast = !lv.isZen && this.currentIndex === LEVELS.length - 1;
      this.el.winKicker.textContent = lv.isZen
        ? "Modo Zen"
        : `Nivel ${String(lv.id).padStart(2, "0")} completado`;
      this.el.winTitle.textContent = isLast
        ? "Colección completada"
        : "Trazo perfecto";
      this.el.btnNext.textContent = lv.isZen
        ? "Otro tablero Zen"
        : isLast
        ? "Probar Modo Zen"
        : "Siguiente nivel";
      this.el.winOverlay.classList.remove("hidden");
    }, 320);
  }

  openLevelsModal() {
    this.el.levelsSummary.textContent = `${this.completed.size} de ${LEVELS.length} completados`;
    this.el.levelsGrid.innerHTML = "";

    LEVELS.forEach((lv, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-tile";
      if (!this.currentLevel.isZen && idx === this.currentIndex) {
        btn.classList.add("is-current");
      }
      if (this.completed.has(lv.id)) {
        btn.classList.add("is-completed");
      }
      btn.title = `${lv.id}. ${lv.name}`;
      btn.textContent = String(lv.id).padStart(2, "0");
      btn.addEventListener("click", () => {
        this.closeLevelsModal();
        this.loadLevel(idx);
      });
      this.el.levelsGrid.appendChild(btn);
    });

    this.el.levelsModal.classList.remove("hidden");
  }

  closeLevelsModal() {
    this.el.levelsModal.classList.add("hidden");
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new TrazoGame();
});
