import { useMemo, useRef, useState } from "react";
import { Lightbulb, RotateCcw, Settings2, Undo2, Volume2, VolumeX } from "lucide-react";

import { Button } from "../components/ui/button";
import { RefreshButton } from "../components/ui/refresh-button";
import { GameCanvas, type Frame } from "../game/GameCanvas";
import { GameMenu, type MenuItem } from "../game/GameMenu";
import { GameOver } from "../game/GameOver";
import { GameSettings } from "../game/GameSettings";
import { Leaderboard, PostScore } from "../game/Leaderboard";
import { Sprite } from "../game/Sprite";
import { useLeaderboard } from "../game/leaderboard";
import { bestScore, saveBest } from "../game/storage";
import { buzz } from "../game/haptics";
import { sfx, isMuted, setMuted, tone } from "../game/sound";
import { Bolts, Particles, Popups, Shake, ease, lerp } from "../game/juice";
import { declareGame, moved, probe, spawned } from "../game/probe";
import { CELLS, COLS, ROWS, Board as Grid, groupScore, roundSetup } from "../game/harvest";
import { GEM_COLOURS, drawBoardGlass, drawFace, drawGem, drawGemIcon, drawLogoIcon, drawSlot, drawStall } from "../game/gems";

declareGame({ style: "puzzle", controls: ["tap"] });

const W = 360;
const H = 640;
const BOARD_X = 12;
const BOARD_Y = 104;
const CELL = (W - BOARD_X * 2) / COLS;
const BOARD_W = CELL * COLS;

type Screen = "start" | "playing" | "over";

interface Cell {
  kind: number;
  /** Where it is drawn, in cell units, while it drops into its place. */
  d: number;
}

/** One thing the screen remembers between moves, for Undo. */
interface Snapshot {
  cells: Int16Array;
  score: number;
  moves: number;
  groups: number;
}

interface Splendid {
  text: string;
  colour: string;
  left: number;
  /** True for the end-of-round word, which stays until the round starts again. */
  stay?: boolean;
}

interface Run {
  grid: Grid;
  /** The big word that just stamped itself on the screen: Splendid for a good match. */
  shout: Splendid | null;
  cells: Cell[];
  level: number;
  score: number;
  moves: number;
  groups: number;
  bestChain: number;
  hint: number[];
  hintLeft: number;
  undo: Snapshot | null;
    /** Cells still crackling with electricity after they burst. */
  shocks: Array<{ cell: number; left: number }>;
  over: boolean;
}

function cellsOf(grid: Grid): Cell[] {
  const out: Cell[] = [];
  for (let i = 0; i < COLS * ROWS; i++) out.push({ kind: grid.cells[i], d: i });
  return out;
}

function newRun(level: number): Run {
  const { moves, kinds } = roundSetup(level);
  const grid = new Grid(kinds);
  return { grid, cells: cellsOf(grid), level, score: 0, moves, groups: 0, bestChain: 0, hint: [], hintLeft: 0, undo: null, shocks: [], shout: null, over: false };
}

function cellCentre(i: number): { x: number; y: number } {
  const c = i % COLS;
  const r = (i - c) / COLS;
  return { x: BOARD_X + c * CELL + CELL / 2, y: BOARD_Y + r * CELL + CELL / 2 };
}
/** Which cell a finger at (x, y) is on, or -1 when it is off the board. */
function cellAt(x: number, y: number): number {
  const c = Math.floor((x - BOARD_X) / CELL);
  const r = Math.floor((y - BOARD_Y) / CELL);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
  return r * COLS + c;
}

const fx = {
  particles: new Particles(160),
  shake: new Shake(),
  popups: new Popups(),
  bolts: new Bolts(),
};

/** The colour of the sparks that fly off a gem of this kind. */
const SPARK = ["#9BE8FF", "#FFE7A0", "#B8FFB0", "#FFB3D1", "#D9C2FF", "#FFC08A"];
/** Electricity colours for the bolts: pale cyan with a white core. */
const VOLT = ["#8BE9FF", "#B7F4FF", "#6FD9FF", "#D6FAFF"];

/** The sound of a zap: a fast buzz of high square notes, one step higher for each burst in a chain. */
function zap(step: number) {
  const base = 620 + step * 90;
  for (let i = 0; i < 4; i++) tone(base + (i % 2 ? 240 : 0), 0.035, { type: "square", volume: 0.06, delay: i * 0.028 });
  tone(base * 1.5, 0.09, { type: "sawtooth", slideTo: base * 0.7, volume: 0.05, delay: 0.08 });
}

export default function Game() {
  const [screen, setScreen] = useState<Screen>("start");
  const [scoreOut, setScoreOut] = useState(0);
  const [best, setBest] = useState(() => bestScore("gemharvest"));
  const [level, setLevel] = useState(0);
  const [muted, setMutedState] = useState(() => isMuted());
  const [settings, setSettings] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [chainOut, setChainOut] = useState(0);
  const [groupsOut, setGroupsOut] = useState(0);

  const board = useLeaderboard();
  const hudRef = useRef<HTMLParagraphElement>(null);
  const runRef = useRef<Run>(newRun(0));
  const screenRef = useRef<Screen>("start");
  const bestRef = useRef(best);
  const seen = useRef({ score: -1, chain: -1, groups: -1 });
  /** The cell the finger is on, so a press counts as one tap and not a tap every frame. */
  const heldCell = useRef(-1);
  screenRef.current = screen;
  bestRef.current = best;

  const howTo = [
    "Tap two or more touching gems of the same kind to zap them.",
    "Four or more sets off a chain burst: every gem touching the group gets zapped too.",
    "Groups of six or nine hand back extra moves, so big clusters count.",
    "The round ends when your moves run out or nothing can be grouped.",
  ];

  const powerUps: MenuItem[] = useMemo(
    () => [
      { name: "Chain burst", text: "A group of four or more pops every gem touching it, and can set off the next group.", icon: <Sprite draw={drawGemIcon(4, 26)} width={28} height={28} /> },
      { name: "Bonus moves", text: "Groups of six and nine hand back extra moves.", icon: <Sprite draw={drawGemIcon(1, 26)} width={28} height={28} /> },
      { name: "Hint", text: "Pulses the best group on the board when you are not sure.", icon: <Sprite draw={drawGemIcon(2, 26)} width={28} height={28} /> },
      { name: "Undo", text: "Takes back your last move, once, before you spend another.", icon: <Sprite draw={drawGemIcon(3, 26)} width={28} height={28} /> },
    ],
    [],
  );

  const begin = (nextLevel = 0) => {
    const fresh = newRun(nextLevel);
    runRef.current = fresh;
    setLevel(nextLevel);
    setScoreOut(0);
    setChainOut(0);
    setGroupsOut(0);
    seen.current = { score: -1, chain: -1, groups: -1 };
    setCanUndo(false);
    setSettings(false);
    setScreen("playing");
    probe(fresh.score);
  };

  const finish = (run: Run) => {
    run.over = true;
    setScreen("over");
    probe(run.score);
    const record = saveBest(run.score, "gemharvest");
    if (record) setBest(run.score);
    // The end of the round is a tidy finish: a warm word stays on the board, with a chime.
    if (run.score > 0) sfx.win();
    else sfx.lose();
    run.shout = { text: run.score >= 900 ? "Great job!" : "Well played!", colour: "#FFD84D", left: 2.6, stay: true };
  };

  /** The biggest group on the board right now: the move Hint pulses. */
  const bestGroup = (run: Run): number[] => {
    return run.grid.bestGroup();
  };

  /** Burst the group the finger tapped (or the one Hint showed). Returns true when it counted as a move. */
  const tapCell = (i: number, run: Run, force = false): boolean => {
    if (run.over || i < 0 || run.grid.cells[i] < 0) return false;
    // Colours are scattered, so the gems of a colour are matched wherever they sit: any cell
    // holding a colour with enough of it on the board (three for the face) is a move.
    const group = run.grid.groupOfKind(run.grid.cells[i]);
    if (group.length < 2 && !force) return false;

    run.undo = { cells: new Int16Array(run.grid.cells), score: run.score, moves: run.moves, groups: run.groups };
    const result = run.grid.play(i);
    if (!result) return false;
    setCanUndo(true);
    moved();
    run.moves = Math.max(0, run.moves - 1) + result.bonus;
    run.score += result.score;
    run.groups += 1;
    run.bestChain = Math.max(run.bestChain, result.chainDepth);
    run.hint = [];
    run.hintLeft = 0;
    if (result.chainDepth > 1) spawned("chain-burst");

    // The same colour in a straight line is rare and special: every gem of that line gets a real
    // shock, bolts running down it, a heavier buzz in the hand and a zap. Everything else is just a
    // quiet sparkle with no electricity and no vibration.
    const lined = result.lined;
    const { x: gx, y: gy } = cellCentre(i);
    if (lined) {
      fx.shake.hit(Math.min(9, 3 + result.chainDepth), result.chainDepth > 1 ? 0.3 : 0.2);
      for (const cell of result.lineUp) {
        const { x, y } = cellCentre(cell);
        const colour = SPARK[((run.cells[cell].kind % SPARK.length) + SPARK.length) % SPARK.length];
        fx.particles.burst(x, y, { count: 7, color: colour, speed: 160, life: 0.32, size: 3 });
        fx.bolts.crackle(x, y, CELL * 0.46, 3, VOLT[cell % VOLT.length]);
      }
      // One long bolt down the line, cell to cell, so the straight match reads at a glance.
      for (let k = 1; k < result.lineUp.length; k++) {
        const a = cellCentre(result.lineUp[k - 1]);
        const b = cellCentre(result.lineUp[k]);
        fx.bolts.bolt(a.x, a.y, b.x, b.y, { color: VOLT[k % VOLT.length], jag: 7, life: 0.26, width: 2.2 });
      }
      // Electric zap, climbing with each chain.
      zap([1, 2, 3, 4, 5][Math.min(4, result.chainDepth) - 1]);
      [523, 659, 784, 988, 1175].slice(0, Math.min(5, result.chainDepth + 1)).forEach((f, n) => tone(f, 0.1, { delay: 0.08 + n * 0.06, type: "triangle" }));
      // The heavy buzz: a long one for a chain, a longer one still for the face blast.
      const blasted = result.cleared.length >= CELLS * 0.6;
      buzz(blasted ? "blast" : result.chainDepth > 1 ? "hit" : "collect");
    } else {
      // No line, no shock: a quiet shiver of sparks and a light two-note chime, nothing in the hand.
      fx.shake.hit(1, 0.08);
      for (const cell of result.group) {
        const { x, y } = cellCentre(cell);
        const colour = SPARK[((run.cells[cell].kind % SPARK.length) + SPARK.length) % SPARK.length];
        fx.particles.burst(x, y, { count: 3, color: colour, speed: 90, life: 0.24, size: 2.5 });
      }
      tone(659, 0.08, { type: "triangle", volume: 0.07 });
      tone(880, 0.09, { type: "triangle", volume: 0.06, delay: 0.06 });
    }
    fx.popups.add(gx, gy - 10, "+" + result.score, "#FFC24D");
    if (result.chainDepth > 1) fx.popups.add(gx, gy - 34, "Chain x" + result.chainDepth + "!", "#EADFFF");
    fx.popups.add(gx, gy - 54, "+" + result.score, "#FFFFFF");

    // The points count on above the gems they came from, one number per colour matched.
    const seenKind: number[] = [];
    for (const cell of result.group) {
      const kind = run.cells[cell].kind;
      if (seenKind.indexOf(kind) >= 0) continue;
      seenKind.push(kind);
      const p = cellCentre(cell);
      const count = result.group.filter((n) => run.cells[n].kind === kind).length;
      const share = groupScore(count) * Math.max(1, result.chainDepth);
      const colour = SPARK[((kind % SPARK.length) + SPARK.length) % SPARK.length];
      fx.popups.add(p.x, p.y - 16, "+" + share, colour);
    }

    // A rare shock in a straight line gets the big word on the screen.
    if (lined) {
      const blasted = result.cleared.length >= CELLS * 0.6;
      run.shout = blasted
        ? { text: "Boom!", colour: "#FF9AD5", left: 1.3 }
        : { text: result.lineUp.length >= 4 ? "Wooow!" : "Splendid", colour: "#FFD84D", left: 1.2 };
    }

    // The gems tumble down into the gaps; ones new from the top start a row above the board.
    const cells = run.cells;
    for (let n = 0; n < cells.length; n++) {
      const kind = run.grid.cells[n];
      if (cells[n].kind < 0 && kind >= 0) cells[n].d = n - ROWS;
      else if (result.cleared.indexOf(n) >= 0) cells[n].d = n - CELL;
      cells[n].kind = kind;
    }
    // Only a straight-line group crackles on after the burst; anything else just fades.
    if (lined) for (const cell of result.lineUp) run.shocks.push({ cell, left: 0.34 });

    probe(run.score);
    if (run.moves <= 0 || run.grid.stuck()) finish(run);
    else if (!bestGroup(run).length) run.grid.shuffle();

    const last = seen.current;
    if (last.score !== run.score) setScoreOut(run.score);
    if (last.chain !== run.bestChain) setChainOut(run.bestChain);
    if (last.groups !== run.groups) setGroupsOut(run.groups);
    last.score = run.score;
    last.chain = run.bestChain;
    last.groups = run.groups;
    return true;
  };

  const drawHud = (ctx: CanvasRenderingContext2D, run: Run, bestNow: number, time: number) => {
    ctx.fillStyle = "rgba(10, 12, 20, 0.62)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(12, 12, W - 24, 76, 14);
    else ctx.rect(12, 12, W - 24, 76);
    ctx.fill();
    // A plain score panel over the canvas so the drawn HUD is readable as text too.
    const movesNow = Math.max(0, Math.floor(run.moves));
    if (hudRef.current) {
      const scoreText = Math.floor(run.score).toLocaleString();
      const bestText = Math.floor(Math.max(bestNow, run.score)).toLocaleString();
      const movesText = movesNow + (movesNow === 1 ? " move" : " moves");
      hudRef.current.textContent = "Score " + scoreText + "  ·  Best " + bestText + "  ·  " + movesText;
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText(Math.floor(run.score).toLocaleString(), 24, 44);
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText("Best " + Math.floor(Math.max(bestNow, run.score)).toLocaleString() + "  ·  Round " + (run.level + 1), 24, 62);

    // Moves left, big in the corner, pulsing faster over the last few.
    const low = run.moves <= 3;
    const pulse = low ? 1 + Math.sin(time * 8) * 0.06 : 1;
    ctx.textAlign = "right";
    ctx.fillStyle = low ? "#FF7A93" : "#FFC24D";
    ctx.font = "bold " + Math.round(30 * pulse) + "px system-ui, sans-serif";
    ctx.fillText(String(run.moves), W - 24, 44);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText("Moves", W - 24, 62);
    ctx.textAlign = "left";
    if (low) {
      ctx.strokeStyle = "rgba(255,122,147,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(14, 14, W - 28, 72, 12);
      else ctx.rect(14, 14, W - 28, 72);
      ctx.stroke();
    }
  };

  const drawWorld = (ctx: CanvasRenderingContext2D, dt: number, time: number, run: Run) => {
    ctx.clearRect(0, 0, W, H);
    drawStall(ctx, W, H, time);
    if (dt > 0) drawHud(ctx, run, bestRef.current, time);
    drawBoardGlass(ctx, BOARD_X - 2, BOARD_Y - 2, BOARD_W + 4, ROWS * CELL + 4, 20);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        drawSlot(ctx, BOARD_X + c * CELL + 3, BOARD_Y + r * CELL + 3, CELL - 6, CELL - 6);
      }
    }

    // The gems, sliding into place after a drop, and the hint breathing gently.
    const cells = run.cells;
    for (let n = 0; n < cells.length; n++) {
      const cell = cells[n];
      if (cell.kind < 0) continue;
      cell.d = lerp(cell.d, n, Math.min(1, dt * 13));
      if (Math.abs(cell.d - n) < 0.02) cell.d = n;
      const c = n % COLS;
      const r = (cell.d - c) / COLS;
      const x = BOARD_X + c * CELL + CELL / 2;
      const y = BOARD_Y + r * CELL + CELL / 2;
      const hinted = dt > 0 && run.hint.indexOf(n) >= 0;
      const glow = hinted ? 0.55 + Math.sin(time * 6) * 0.35 : 0;
      const size = CELL * (hinted ? 0.8 + Math.sin(time * 6) * 0.03 : 0.8);
      if (cell.kind === run.grid.faceKind) drawFace(ctx, x, y, size, time, glow);
      else drawGem(ctx, x, y, size, cell.kind, glow);    }

    // The word for a good match: it punches in with a bounce over the board, then fades away.
    if (dt > 0 && run.shout) {
      const shout = run.shout;
      if (!shout.stay) shout.left -= dt;
      if (!shout.stay && shout.left <= 0) {
        run.shout = null;
      } else {
        const age = shout.stay ? 1.2 : 1.2 - Math.min(1.2, shout.left);
        const pop = age < 0.22 ? ease.back(age / 0.22) : 1;
        const fade = shout.stay ? 1 : shout.left < 0.35 ? shout.left / 0.35 : 1;        const cx = W / 2;
        const cy = BOARD_Y + (ROWS * CELL) / 2 - 10;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(cx, cy);
        ctx.scale(0.6 + pop * 0.4, 0.6 + pop * 0.4);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 54px Georgia, 'Times New Roman', serif";
        ctx.lineWidth = 10;
        ctx.strokeStyle = "rgba(18, 8, 28, 0.92)";
        ctx.strokeText(shout.text, 0, 0);
        ctx.fillStyle = shout.colour;
        ctx.fillText(shout.text, 0, 0);
        ctx.restore();
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.globalAlpha = 1;
      }
    }

    // A cell that just burst keeps crackling for a moment: small arcs and a thin spark ring, no light.
    if (dt > 0) {
      for (let i = run.shocks.length - 1; i >= 0; i--) {
        const shock = run.shocks[i];
        shock.left -= dt;
        if (shock.left <= 0) {
          run.shocks.splice(i, 1);
          continue;
        }
        const t = shock.left / 0.26;
        const { x, y } = cellCentre(shock.cell);
        // Fresh arcs a few times as it dies down, so it flickers like a live wire.
        if (Math.random() < 0.5) fx.bolts.crackle(x, y, CELL * 0.55, 2, VOLT[shock.cell % VOLT.length]);
        ctx.globalAlpha = Math.min(1, t) * 0.55;
        ctx.strokeStyle = VOLT[shock.cell % VOLT.length];
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, CELL * (0.42 - (1 - t) * 0.16), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (run.hintLeft > 0) {
        run.hintLeft -= dt;
        for (const n of run.hint) {
          const c = n % COLS;
          const r = (n - c) / COLS;
          const x = BOARD_X + c * CELL + CELL / 2;
          const y = BOARD_Y + r * CELL + CELL / 2;
          ctx.globalAlpha = 0.4 + Math.sin(time * 7) * 0.25;
          ctx.strokeStyle = "#FFE9B0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, CELL * 0.45, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (run.hintLeft <= 0) run.hint = [];
      }
    }

    ctx.textAlign = "left";
  };

  const onFrame = ({ ctx, dt, time, input }: Frame) => {
    const run = runRef.current;
    if (input.pointer.down && !run.over) {
      const at = cellAt(input.pointer.x, input.pointer.y);
      // One tap is one move: the finger has to lift before the same cell counts again.
      if (at >= 0 && at !== heldCell.current) {
        heldCell.current = at;
        if (!tapCell(at, run)) {
          // Nothing to match there: a gentle word only, no buzz and no lightning, and the rest of
          // the board can be tried at once.
          heldCell.current = -1;
          if (run.grid.cells[at] >= 0) {
            const p = cellCentre(at);
            fx.popups.add(p.x, p.y - 6, "Group it", "#C9B8E8");
          }
        }
      }
    } else {
      heldCell.current = -1;
    }
    if (input.actionPressed && !run.over) {
      // Enter, Space or a tap on the action button plays the best group, so it can be played that way too.
      const best = bestGroup(run);
      if (best.length) tapCell(best[0], run, true);
    }
    fx.shake.update(dt);
    ctx.save();
    fx.shake.apply(ctx);
    drawWorld(ctx, dt, time, run);
    fx.particles.update(dt);
    fx.particles.draw(ctx);
    fx.bolts.update(dt);
    fx.bolts.draw(ctx);
    fx.popups.update(dt);
    fx.popups.draw(ctx, "bold 18px system-ui, sans-serif");
    ctx.restore();
    probe(run.score, BOARD_X + CELL / 2, BOARD_Y + CELL / 2, run.level + 1);
  };

  /** The start and game-over screens: the stall and the board behind them, standing still. */
  const onIdleFrame = ({ ctx, time }: Frame) => {
    drawWorld(ctx, 0, time, runRef.current);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) sfx.tap();
  };

  const useHint = () => {
    const run = runRef.current;
    if (screenRef.current !== "playing" || run.over) return;
    run.hint = bestGroup(run);
    run.hintLeft = 3;
    sfx.tap();
  };

  const useUndo = () => {
    const run = runRef.current;
    if (screenRef.current !== "playing" || !run.undo) return;
    const prev = run.undo;
    const grid = new Grid(4);
    grid.cells = new Int16Array(prev.cells);
    grid.kinds = run.grid.kinds;
    run.grid = grid;
    run.cells = cellsOf(grid);
    run.score = prev.score;
    run.moves = prev.moves;
    run.groups = prev.groups;
    run.undo = null;
    run.hint = [];
    run.hintLeft = 0;
    run.shocks = [];
    run.shout = null;
    setCanUndo(false);
    setScoreOut(run.score);
    setGroupsOut(run.groups);
    seen.current.score = run.score;
    seen.current.groups = run.groups;
    probe(run.score);
    sfx.tap();
  };

  return (
    <div className="mx-auto w-full max-w-md px-3 pb-4">
      <div className="flex items-center justify-between gap-2 py-2">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold tracking-tight">Gem Harvest</h1>
          <p className="text-xs text-muted-foreground">Best {best.toLocaleString()}</p>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton label="Refresh leaderboard" />
          <Button variant="ghost" size="sm" className="min-h-11" aria-label={muted ? "Unmute sound" : "Mute sound"} onClick={toggleMute}>
            {muted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
          </Button>
          <Button variant="ghost" size="sm" className="min-h-11" aria-label="Settings" aria-expanded={settings} onClick={() => setSettings((v) => !v)}>
            <Settings2 className="size-5" aria-hidden />
          </Button>
        </div>
      </div>

      {settings && (
        <div className="mb-2 rounded-xl border border-border bg-card p-3">
          <GameSettings />
        </div>
      )}

      <div className="relative">
        <p
          ref={hudRef}
          aria-live="off"
          className="pointer-events-none absolute inset-x-3 top-3 z-10 truncate text-center text-xs font-semibold tabular-nums text-foreground"
        >
          Score 0  ·  Best {best.toLocaleString()}  ·  0 moves
        </p>
        <GameCanvas
          width={W}
          height={H}
          paused={screen !== "playing"}
          onFrame={onFrame}
          onIdleFrame={onIdleFrame}
          onHidden={() => setScreen((s) => (s === "playing" ? "start" : s))}
          label="Gem Harvest board: a grid of gems to match"
        />

        {screen === "start" && (
          <GameMenu
            className="absolute inset-x-3 bottom-3"
            title="Gem Harvest"
            tagline="Burst gems before the stall shuts"
            art={<Sprite draw={drawLogoIcon(60)} width={60} height={60} label="Gem Harvest logo: four coloured balls crackling with electricity" />}
            best={best}
            onPlay={() => begin(0)}
            playTestId="gb-play"
            howTo={howTo}
            powerUps={powerUps}
            wallet
          />
        )}

        {screen === "over" && (
          <GameOver
            score={scoreOut}
            best={best}
            onAgain={() => begin(0)}
            shareText={"I scored " + scoreOut.toLocaleString() + " in Gem Harvest"}
            stats={[
              { label: "Groups", value: groupsOut },
              { label: "Best chain", value: "x" + Math.max(1, chainOut) },
              { label: "Round", value: level + 1 },
            ]}
          >
            <PostScore board={board} score={scoreOut} extra={"round" + (level + 1)} />
          </GameOver>
        )}
      </div>

      {screen === "playing" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" className="min-h-12 justify-center" onClick={useHint}>
            <Lightbulb className="size-4" aria-hidden />
            Hint
          </Button>
          <Button variant="outline" className="min-h-12 justify-center" onClick={useUndo} disabled={!canUndo}>
            <Undo2 className="size-4" aria-hidden />
            Undo
          </Button>
        </div>
      )}

      <p className="mt-3 text-center text-xs text-muted-foreground">
        Tap two or more touching gems of the same kind. Four or more sets off a chain burst.
      </p>

      <Leaderboard board={board} title="Leaderboard" className="mt-6" icon={() => <Sprite draw={drawGemIcon(1, 20)} width={20} height={20} />} />
    </div>
  );
}
