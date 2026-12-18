// Gem Harvest: the rules of the game, with nothing about drawing or the page in it, so the same
// board can be played by the canvas, checked by GoodBuild's game check, and used for the hint.

export const COLS = 7;
export const ROWS = 7;
export const CELLS = COLS * ROWS;

/** Four or more in one group sets off the chain burst. */
export const CHAIN_AT = 4;

/** Moves a round starts with, and how many kinds of gem are on the board: each round is tighter. */
export function roundSetup(level: number): { moves: number; kinds: number } {
  return { moves: Math.max(13, 24 - level * 2), kinds: Math.min(5, 3 + Math.floor(level / 3)) };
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

  constructor(public kinds = 4, cells?: Int16Array) {
    this.cells = cells ?? new Int16Array(CELLS);
    if (!cells) this.fill();
  }

  at(c: number, r: number): number {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
    return this.cells[r * COLS + c];
  }

  clone(): Board {
    return new Board(this.kinds, new Int16Array(this.cells));
  }

  /** Rub out the board and scatter gems again. */
  fill(): void {
    for (let i = 0; i < CELLS; i++) this.cells[i] = Math.floor(Math.random() * this.kinds);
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

  /** Every group of two or more: the moves this board offers. */
  groups(): number[][] {
    const out: number[][] = [];
    const taken = new Uint8Array(CELLS);
    for (let i = 0; i < CELLS; i++) {
      if (taken[i] || this.cells[i] < 0) continue;
      const group = this.groupAt(i);
      for (const g of group) taken[g] = 1;
      if (group.length >= 2) out.push(group);
    }
    return out;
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

  /** No group of two or more left: the round has nowhere to go and ends. */
  stuck(): boolean {
    for (let i = 0; i < CELLS; i++) {
      const kind = this.cells[i];
      if (kind < 0) continue;
      const c = i % COLS;
      const r = (i - c) / COLS;
      if (c < COLS - 1 && this.cells[i + 1] === kind) return false;
      if (r < ROWS - 1 && this.cells[i + COLS] === kind) return false;
    }
    return true;
  }

  /**
   * Clear the group at cell i, set off the chain burst when it is four or more, and let new gems
   * drop in. Returns null when that cell is not part of a group of two or more: not a move.
   */
  play(i: number): MoveResult | null {
    const group = this.groupAt(i);
    if (group.length < 2) return null;
    const cleared: number[] = [];
    const landed = new Uint8Array(CELLS);
    let queue = group;
    let chainDepth = 0;
    let total = 0;

    for (let depth = 0; depth < 5 && queue.length; depth++) {
      chainDepth++;
      for (const cell of queue) {
        if (this.cells[cell] < 0) continue;
        this.cells[cell] = -1;
        cleared.push(cell);
      }
      if (depth === 0) {
        total += groupScore(group.length);
      } else {
        total += 40 * Math.min(queue.length, 6);
      }
      // Four or more in the burst: every gem touching it, of any kind, goes up as well.
      if (queue.length >= CHAIN_AT) {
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
    return {
      group,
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
        if (v < 0) continue;
        if (write !== r) {
          this.cells[write * COLS + c] = v;
          this.cells[r * COLS + c] = -1;
        }
        landed[write * COLS + c] = 1;
        write--;
      }
      for (let r = write; r >= 0; r--) {
        this.cells[r * COLS + c] = Math.floor(Math.random() * this.kinds);
        landed[r * COLS + c] = 1;
      }
    }
  }
}
