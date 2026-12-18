// Gem Harvest: the rules of the game, with nothing about drawing or the page in it, so the same
// board can be played by the canvas, checked by GoodBuild's game check, and used for the hint.

export const COLS = 7;
export const ROWS = 7;
export const CELLS = COLS * ROWS;

/** Four or more in one group sets off the chain burst. */
export const CHAIN_AT = 4;

/** Slot values that are not a gem kind: -3 marks the bonus face in the deal, -2 an empty slot. */
export const FACE = -3;
export const EMPTY = -2;

/** How many real gem colours a board can hold at most. */
export const GEM_KINDS = 6;

/** A group this big that holds the face colour sets off the big blast: nearly every other gem goes. */
export const FACE_BLAST_AT = 3;

/** Moves a round starts with, and how many kinds of gem are on the board: each round is tighter. */
export function roundSetup(level: number): { moves: number; kinds: number } {
  return { moves: Math.max(9, 18 - level * 2), kinds: Math.min(5, 4 + Math.floor((level + 1) / 2)) };
}

/**
 * Deal the board so the same colours are scattered: no two touching gems of the same kind start
 * side by side, so every group has to be found across the grid.
 */
export function scatter(cells: Int16Array, kinds: number): void {
  for (let i = 0; i < cells.length; i++) {
    const c = i % COLS;
    const r = (i - c) / COLS;
    const taken = new Set<number>();
    if (c > 0 && cells[i - 1] >= 0) taken.add(cells[i - 1]);
    if (r > 0 && cells[i - COLS] >= 0) taken.add(cells[i - COLS]);
    let kind = Math.floor(Math.random() * kinds);
    for (let tries = 0; tries < 12 && taken.has(kind); tries++) kind = Math.floor(Math.random() * kinds);
    cells[i] = kind;
  }
  // One face is seeded per round, well away from the edges so it can be reached.
  const faceColour = kinds < GEM_KINDS ? kinds : 0;
  const spot = (1 + Math.floor(Math.random() * (ROWS - 2))) * COLS + (1 + Math.floor(Math.random() * (COLS - 2)));
  cells[spot] = faceColour;
  // Its colour keeps a small group of its own scattered around it, so the face can be matched: three
  // of its colour, apart from each other, so a pair of them is a move that fires the blast.
  const faceSpots: number[] = [spot];
  for (let extra = 0; extra < 2; extra++) {
    for (let tries = 0; tries < 32; tries++) {
      const n = Math.floor(Math.random() * cells.length);
      const c = n % COLS;
      const r = (n - c) / COLS;
      const apart = faceSpots.every((s) => Math.max(Math.abs((s % COLS) - c), Math.abs(((s - (s % COLS)) / COLS) - r)) > 1);
      if (cells[n] !== faceColour && apart) {
        cells[n] = faceColour;
        faceSpots.push(n);
        break;
      }
    }
  }
}

/** The score for clearing a group of `size` gems. Bigger groups pay far better than small ones. */
export function groupScore(size: number): number {
  if (size < 2) return 0;
  return size * 10 + Math.max(0, size - 2) * (size - 1) * 4;
}

/** Extra moves a big group hands back: big groups keep the round alive. */
export function bonusMoves(size: number): number {
  return size >= 9 ? 2 : size >= 6 ? 1 : 0;
}

export interface MoveResult {
  /** The group that was tapped. */
  group: number[];
  /** The cells of the tapped group that share a straight line (a row, a column or a diagonal). */
  lineUp: number[];
  /** True when three or more of the matched colour stood in one straight line: the rare shock. */
  lined: boolean;
  groupSize: number;
  /** Every cell cleared, the group and the chain burst, in the order the light reached them. */
  cleared: number[];
  /** How many bursts ran: 1 for the group alone, up to 4 with the chain. */
  chainDepth: number;
  /** The score for the move, chain multiplier included. */
  score: number;
  /** Moves handed back by this group. */
  bonus: number;
  /** The cells that had a gem drop into them after the burst. */
  landed: boolean[];
}

/**
 * The board: a flat array of gem kinds, -1 for an empty cell. Dealt with the kit's seeded random
 * while GoodBuild checks the game, so every check plays the same deal.
 */
export class Board {
  cells: Int16Array;
  private seen = new Uint8Array(CELLS);
  private touched = new Uint8Array(CELLS);

  constructor(kinds = 4, cells?: Int16Array) {
    // One extra kind is reserved for the face, so cells only ever hold real colours.
    this.kinds = Math.min(kinds + 1, GEM_KINDS);
    this.cells = cells ?? new Int16Array(CELLS);
    if (!cells) this.fill();
  }

  kinds: number;

  /**
   * A face only lights on the right colour: a face matches with the colour the board deals it, and
   * that colour is picked fresh for every deal. Faces of the same colour also match each other.
   */
  get faceKind(): number {
    return this.kinds;
  }

  at(c: number, r: number): number {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
    return this.cells[r * COLS + c];
  }

  clone(): Board {
    return new Board(this.kinds, new Int16Array(this.cells));
  }

  /** Rub out the board and scatter gems again, with the same colours kept apart. */
  fill(): void {
    scatter(this.cells, this.kinds);
  }

  /** The kind of gem a random new gem is: a face-coloured gem now and then, most often a plain colour. */
  private fresh(): number {
    if (Math.random() < 0.06) return this.faceKind;
    return Math.floor(Math.random() * Math.min(this.kinds, GEM_KINDS));
  }

  /** The whole group of touching gems of the same kind as the gem at cell i. */
  groupAt(i: number): number[] {
    const kind = this.cells[i];
    const out: number[] = [];
    if (kind < 0) return out;
    this.seen.fill(0);
    const stack = [i];
    this.seen[i] = 1;
    while (stack.length) {
      const at = stack.pop() as number;
      out.push(at);
      const c = at % COLS;
      const r = (at - c) / COLS;
      if (c > 0 && !this.seen[at - 1] && this.cells[at - 1] === kind) {
        this.seen[at - 1] = 1;
        stack.push(at - 1);
      }
      if (c < COLS - 1 && !this.seen[at + 1] && this.cells[at + 1] === kind) {
        this.seen[at + 1] = 1;
        stack.push(at + 1);
      }
      if (r > 0 && !this.seen[at - COLS] && this.cells[at - COLS] === kind) {
        this.seen[at - COLS] = 1;
        stack.push(at - COLS);
      }
      if (r < ROWS - 1 && !this.seen[at + COLS] && this.cells[at + COLS] === kind) {
        this.seen[at + COLS] = 1;
        stack.push(at + COLS);
      }
    }
    return out;
  }

  /**
   * Every group of the same kind worth matching, touching or not. With the colours scattered the
   * gems of a colour sit apart, so any pair of the same kind is a move: tap one of them to match
   * them. Faces are only matched when three or more are together.
   */
  groups(): number[][] {
    const buckets = new Map<number, number[]>();
    for (let i = 0; i < CELLS; i++) {
      const k = this.cells[i];
      if (k === EMPTY) continue;
      const list = buckets.get(k);
      if (list) list.push(i);
      else buckets.set(k, [i]);
    }
    const out: number[][] = [];
    for (const [kind, list] of buckets) {
      if (kind === this.faceKind) {
        if (list.length >= FACE_BLAST_AT) out.push(list);
      } else if (list.length >= 2) {
        out.push(list);
      }
    }
    return out;
  }

  /** The biggest group of a colour on the board, used after a blast fills the board again. */
  private biggestGroup(): number[] {
    let best: number[] = [];
    for (const group of this.groups()) {
      if (group.length >= CHAIN_AT && group.length > best.length && this.cells[group[0]] !== this.faceKind) best = group;
    }
    return best;
  }

  /** The group of a kind that shares the most with the board around it, for the hint. */
  groupOfKind(kind: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < CELLS; i++) if (this.cells[i] === kind) out.push(i);
    if (kind === this.faceKind) return out.length >= FACE_BLAST_AT ? out : [];
    return out.length >= 2 ? out : [];
  }

  /**
   * The cells of a group that stand in one straight line: a row, a column, or a clean diagonal.
   * Three or more together in a line is what earns the shock.
   */
  lineOf(group: number[]): number[] {
    const cols = new Map<number, number[]>();
    const rows = new Map<number, number[]>();
    const diagDown = new Map<number, number[]>();
    const diagUp = new Map<number, number[]>();
    const push = (m: Map<number, number[]>, key: number, cell: number) => {
      const list = m.get(key);
      if (list) list.push(cell);
      else m.set(key, [cell]);
    };
    for (const cell of group) {
      const c = cell % COLS;
      const r = (cell - c) / COLS;
      push(cols, c, cell);
      push(rows, r, cell);
      push(diagDown, r - c, cell);
      push(diagUp, r + c, cell);
    }
    let best: number[] = [];
    for (const map of [rows, cols, diagDown, diagUp]) {
      for (const list of map.values()) if (list.length > best.length) best = list;
    }
    return best;
  }

  /** True when three or more gems of this group sit in one straight line. */
  lined(group: number[]): boolean {
    return this.lineOf(group).length >= 3;
  }

  /** Whether the cell holds the bonus face: drawn as the face, matched as its own colour. */
  isFace(i: number): boolean {
    return i >= 0 && i < CELLS && this.cells[i] === this.faceKind;
  }

  /** What clearing this group would pay, chain burst included: used to pick the hint. */
  valueOf(group: number[]): number {
    let value = groupScore(group.length) + bonusMoves(group.length) * 60;
    for (const cell of group) {
      const c = cell % COLS;
      const r = (cell - c) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
          if (this.cells[nr * COLS + nc] >= 0) value += 2;
        }
      }
    }
    return value;
  }

  /** The biggest, most useful group on the board right now: the hint. */
  bestGroup(): number[] {
    let best: number[] = [];
    let bestValue = -1;
    for (const group of this.groups()) {
      const value = this.valueOf(group);
      if (value > bestValue) {
        bestValue = value;
        best = group;
      }
    }
    return best;
  }

  /**
   * Scatter the board again, keeping its gem kinds and size: used when the deal in front of the
   * player has no group of two or more left, so the round always has a move to make.
   */
  shuffle(): void {
    this.fill();
  }

  /** No group worth matching left: the round has nowhere to go and ends. */
  stuck(): boolean {
    return this.groups().length === 0;
  }

  /**
   * Clear the group at cell i. A face matched in a big enough group sets off the big blast: nearly
   * every other gem goes. Four or more still sets off the chain burst. Returns null when that cell
   * is not part of a group of two or more: not a move.
   */
  play(i: number): MoveResult | null {
    const kind = this.cells[i];
    if (kind < 0) return null;
    const group = this.groupOfKind(kind);
    if (group.length < 2) return null;
    const isFaceMove = kind === this.faceKind && group.length >= FACE_BLAST_AT;
    if (kind === this.faceKind && !isFaceMove) return null;
    const cleared: number[] = [];
    const landed = new Uint8Array(CELLS);
    let queue = group;
    let chainDepth = 0;
    let total = 0;

    for (let depth = 0; depth < 5 && queue.length; depth++) {
      chainDepth++;
      for (const cell of queue) {
        if (this.cells[cell] < 0) continue;
        this.cells[cell] = EMPTY;
        cleared.push(cell);
      }
      if (depth === 0) {
        total += groupScore(group.length);
      } else {
        total += 40 * Math.min(queue.length, 6);
      }
      // The big blast: the face matched in a group of three or more clears almost every other gem.
      if (depth === 0 && queue.some((cell) => this.isFace(cell)) && queue.length >= FACE_BLAST_AT) {
        const keep = new Set(queue);
        for (let n = 0; n < CELLS; n++) {
          if (this.cells[n] >= 0 && !keep.has(n)) {
            this.cells[n] = EMPTY;
            cleared.push(n);
          }
        }
        total += 300;
        this.drop(landed);
        // A blast that fills a new large group of a colour sets off one more burst.
        const again = this.biggestGroup();
        queue = again.length >= CHAIN_AT ? again : [];
      } else if (queue.length >= CHAIN_AT) {
        this.touched.fill(0);
        for (const cell of queue) {
          const c = cell % COLS;
          const r = (cell - c) / COLS;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (!dc && !dr) continue;
              const nc = c + dc;
              const nr = r + dr;
              if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
              const n = nr * COLS + nc;
              if (this.cells[n] >= 0) this.touched[n] = 1;
            }
          }
        }
        const next: number[] = [];
        for (let n = 0; n < CELLS; n++) if (this.touched[n]) next.push(n);
        queue = next;
      } else {
        queue = [];
      }
      if (queue.length) this.drop(landed);
    }
    if (chainDepth > 1) {
      this.drop(landed);
      total *= chainDepth;
    }
    const lineUp = this.lineOf(group);
    return {
      group,
      lineUp,
      lined: lineUp.length >= 3,
      groupSize: group.length,
      cleared,
      chainDepth,
      score: total,
      bonus: bonusMoves(group.length),
      landed: Array.from(landed, (v) => v === 1),
    };
  }

  /** Gems above a gap fall into it, and new gems rain in from the top. Marks where they landed. */
  private drop(landed: Uint8Array): void {
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const v = this.cells[r * COLS + c];
        if (v === EMPTY) continue;
        if (write !== r) {
          this.cells[write * COLS + c] = v;
          this.cells[r * COLS + c] = EMPTY;
        }
        landed[write * COLS + c] = 1;
        write--;
      }
      for (let r = write; r >= 0; r--) {
        this.cells[r * COLS + c] = this.fresh();
        landed[r * COLS + c] = 1;
      }
    }
  }
}
