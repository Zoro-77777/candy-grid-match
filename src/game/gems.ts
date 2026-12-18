// Drawing the gems, the glass board and the night market stall. Each thing is drawn once here and
// used both in the game and, through <Sprite>, in the menu, the power-up list and the leaderboard.

export const GEM_COLOURS = [
  ["#FF4D6D", "#A8143C", "#FFD6DE"], // ruby
  ["#3DDC97", "#0E7A54", "#D2FFEF"], // jade
  ["#A78BFA", "#5B2CA8", "#EADFFF"], // amethyst
  ["#FFC24D", "#B27200", "#FFF0C7"], // amber
  ["#54C8FF", "#0B6FA4", "#D8F2FF"], // sapphire
];

/** A glossy faceted gem: a circle, its glow, and the facets catching the light. */
export function drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, kind: number, glow = 0): void {
  const [light, dark, shine] = GEM_COLOURS[((kind % GEM_COLOURS.length) + GEM_COLOURS.length) % GEM_COLOURS.length];
  const r = size / 2;
  if (glow > 0) {
    ctx.globalAlpha = Math.min(0.9, glow);
    const halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.7);
    halo.addColorStop(0, light);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const grad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  grad.addColorStop(0, shine);
  grad.addColorStop(0.34, light);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // Facets: two lighter cuts across the stone.
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y - r * 0.2);
  ctx.lineTo(x + r * 0.12, y - r * 0.62);
  ctx.lineTo(x + r * 0.38, y - r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.1, y + r * 0.5);
  ctx.lineTo(x + r * 0.55, y + r * 0.18);
  ctx.lineTo(x + r * 0.12, y + r * 0.66);
  ctx.closePath();
  ctx.fill();
  // A small catch-light.
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(x - r * 0.36, y - r * 0.42, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = Math.max(1, size * 0.03);
  ctx.beginPath();
  ctx.arc(x, y, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * The bonus face: a glowing violet gem with eyes that blink, a wobbling grin and a sparkle crown.
 * Matched as its own colour, and the only gem that sets off the big blast. Time drives the animation.
 */
export function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number, glow = 0): void {
  const r = size / 2;
  const pulse = 0.5 + 0.5 * Math.sin(time * 4);
  if (glow > 0) {
    ctx.globalAlpha = Math.min(0.9, glow);
    const hintHalo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.8);
    hintHalo.addColorStop(0, "#FFE58A");
    hintHalo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = hintHalo;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 0.35 + 0.25 * pulse;
  const halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.8);
  halo.addColorStop(0, "#C9A6FF");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const grad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  grad.addColorStop(0, "#F3E6FF");
  grad.addColorStop(0.35, "#B472FF");
  grad.addColorStop(1, "#4B1880");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.beginPath();
  ctx.arc(x, y, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Eyes that blink every few seconds.
  const blink = Math.sin(time * 1.6) > 0.96 ? 0.15 : 1;
  ctx.fillStyle = "#1B0A2E";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + side * r * 0.32, y - r * 0.16, r * 0.13, r * 0.2 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#FFFFFF";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * r * 0.32 - r * 0.04, y - r * 0.22, r * 0.05 * blink, 0, Math.PI * 2);
    ctx.fill();
  }
  // A grin that grows and shrinks as it giggles.
  const grin = 0.22 + 0.12 * pulse;
  ctx.strokeStyle = "#1B0A2E";
  ctx.lineWidth = Math.max(1.2, size * 0.06);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y + r * 0.12, r * 0.42, 0.15 * Math.PI, (1 - 0.15) * Math.PI - grin * 0.3);
  ctx.stroke();
  // A little crown of sparks above the head.
  ctx.fillStyle = "#FFE58A";
  for (let i = -1; i <= 1; i++) {
    const sx = x + i * r * 0.34;
    const sy = y - r * 0.86 - (i === 0 ? r * 0.12 : 0);
    ctx.beginPath();
    ctx.arc(sx, sy + Math.sin(time * 5 + i) * r * 0.04, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A single gem for a <Sprite>: the draw callback Sprite wants. */
export function drawGemIcon(kind: number, size: number) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    drawGem(ctx, w / 2, h / 2, Math.min(w, h) * 0.86, kind);
  };
}

/** A smiley face for the bonus gem, so the menu and the power-up list show it too. */
export function drawFaceIcon(size: number) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    drawFace(ctx, w / 2, h / 2, Math.min(w, h) * 0.86, 0.6);
  };
}

/** One empty slot on the plum glass: a darker rounded square the gem sits in. */
export function drawSlot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = "rgba(28, 12, 38, 0.62)";
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, 10);
  else ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The dark plum glass the board sits on, with a sheen across the top. */
export function drawBoardGlass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius = 18): void {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "#34123f");
  grad.addColorStop(0.5, "#25102f");
  grad.addColorStop(1, "#1b0b24");
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x + 6, y + 5, w - 12, Math.min(46, h * 0.14), radius * 0.6);
  else ctx.rect(x + 6, y + 5, w - 12, Math.min(46, h * 0.14));
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The night sky, the stall's awning and its lanterns, drawn behind the board. */
export function drawStall(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#1a0c26");
  sky.addColorStop(0.55, "#2a1033");
  sky.addColorStop(1, "#12060f");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // A scatter of stars, fixed by position so they don't flicker.
  ctx.fillStyle = "rgba(255,240,220,0.55)";
  for (let i = 0; i < 26; i++) {
    const sx = ((i * 97) % w) + 4;
    const sy = ((i * 53) % 92) + 4;
    const tw = 0.6 + 0.4 * Math.sin(time * 1.4 + i);
    ctx.globalAlpha = 0.35 * tw + 0.2;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // The awning at the top: alternating plum and deep red stripes.
  const stripes = 12;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#4a1338" : "#6b1630";
    ctx.fillRect(i * sw, 0, sw + 0.5, 14);
  }
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(0, 14, w, 3);

  // Lanterns hanging either side, breathing gently.
  for (let i = 0; i < 3; i++) {
    const lx = 26 + i * (w - 52) / 2;
    const ly = 40 + (i % 2) * 16;
    const glow = 0.5 + 0.3 * Math.sin(time * 1.8 + i * 1.3);
    const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34);
    halo.addColorStop(0, "rgba(255,196,90," + (0.5 * glow).toFixed(3) + ")");
    halo.addColorStop(1, "rgba(255,196,90,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(lx, ly, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFC24D";
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(lx - 0.5, ly - 16, 1, 12);
  }

  // The stall's dark counter along the bottom.
  ctx.fillStyle = "rgba(10, 6, 16, 0.55)";
  ctx.fillRect(0, h - 60, w, 60);
}
