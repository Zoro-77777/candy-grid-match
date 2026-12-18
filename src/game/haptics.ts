import { isMuted } from "./sound";

// A buzz on phones that can (most Android phones; iPhones ignore it). Off with the mute button,
// or on its own with the Vibration switch (GameSettings).
const PATTERNS = {
  tap: [18],
  collect: [22, 30, 24],
  hit: [40, 25, 60],
  blast: [60, 30, 90, 30, 120],
  over: [70, 50, 110],
}

let on = true;
try {
  on = window.localStorage.getItem("game-haptics") !== "0";
} catch {
  /* storage is blocked: vibration stays on */
}

export function hapticsOn(): boolean {
  return on;
}

export function setHaptics(value: boolean): void {
  on = value;
  try {
    window.localStorage.setItem("game-haptics", value ? "1" : "0");
  } catch {
    /* fine */
  }
}

export function buzz(kind: keyof typeof PATTERNS = "tap"): void {
  if (!on || isMuted()) return;
  try {
    navigator.vibrate?.(PATTERNS[kind] as number | number[]);
  } catch {
    /* not allowed here: nothing to do */
  }
}
