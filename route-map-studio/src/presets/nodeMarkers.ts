import type { NodeIcon } from '../types';

/**
 * Minimalist airplane SVG path centered at (0,0) in a ~16x16 unit box,
 * designed to scale smoothly with node radius without looking bulky.
 */
export const AIRPORT_SVG_PATH =
  'M 0 -5.6 L 1.15 -1.4 L 5.4 0.7 L 5.4 2.0 L 1.15 0.9 L 1.15 3.6 L 2.7 4.7 L 2.7 5.6 L 0 4.8 L -2.7 5.6 L -2.7 4.7 L -1.15 3.6 L -1.15 0.9 L -5.4 2.0 L -5.4 0.7 L -1.15 -1.4 Z';

/**
 * Draw a minimalist node marker onto Canvas 2D at (x, y) matching the live SVG canvas.
 */
export function drawNodeMarkerCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  isMajor: boolean,
  icon: NodeIcon | undefined,
  coreColor: string,
  glowHex: string,
  glowStrength: number,
  bgColor: string
) {
  const kind: NodeIcon = icon ?? 'dot';
  const haloR = r * (isMajor ? 3.2 : 2.7);

  // Soft ambient radial glow (shared across all marker types)
  const grad = ctx.createRadialGradient(x, y, r * 0.35, x, y, haloR);
  grad.addColorStop(0, glowHex);
  grad.addColorStop(0.42, `${glowHex}AA`);
  grad.addColorStop(1, `${glowHex}00`);
  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.45 + 0.55 * glowStrength);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);

  if (kind === 'airport') {
    const s = Math.max(0.95, r * 0.28);
    ctx.rotate(-Math.PI / 5);
    ctx.scale(s, s);
    const p = new Path2D(AIRPORT_SVG_PATH);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = glowHex;
    ctx.stroke(p);
    ctx.fillStyle = coreColor;
    ctx.fill(p);
  } else if (kind === 'station') {
    // Crisp rounded square hub badge
    const half = r * 1.15;
    const rad = r * 0.42;
    ctx.beginPath();
    ctx.roundRect(-half, -half, half * 2, half * 2, rad);
    ctx.fillStyle = glowHex;
    ctx.fill();

    const inner = r * 0.68;
    const innerRad = r * 0.24;
    ctx.beginPath();
    ctx.roundRect(-inner, -inner, inner * 2, inner * 2, innerRad);
    ctx.fillStyle = coreColor;
    ctx.fill();
  } else if (kind === 'port') {
    // Minimalist rotated diamond for ferry terminal / port
    const outer = r * 1.38;
    const inner = r * 0.84;
    ctx.beginPath();
    ctx.moveTo(0, -outer);
    ctx.lineTo(outer, 0);
    ctx.lineTo(0, outer);
    ctx.lineTo(-outer, 0);
    ctx.closePath();
    ctx.fillStyle = glowHex;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -inner);
    ctx.lineTo(inner, 0);
    ctx.lineTo(0, inner);
    ctx.lineTo(-inner, 0);
    ctx.closePath();
    ctx.fillStyle = coreColor;
    ctx.fill();
  } else if (kind === 'start') {
    // Hollow glowing ring with dark center + bright core dot
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.42);
    ctx.strokeStyle = coreColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = glowHex;
    ctx.fill();
  } else if (kind === 'end') {
    // Target double-ring with bright core
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.62, 0, Math.PI * 2);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = glowHex;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
    ctx.fillStyle = glowHex;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = coreColor;
    ctx.fill();
  } else {
    // Classic glowing dot
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
    ctx.fillStyle = glowHex;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = coreColor;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Render a minimalist node marker as SVG markup string for layered SVG export.
 */
export function buildNodeMarkerSvgMarkup(
  x: number,
  y: number,
  r: number,
  isMajor: boolean,
  icon: NodeIcon | undefined,
  coreColor: string,
  glowHex: string,
  glowStrength: number,
  bgColor: string,
  idLabel: string
): string {
  const kind: NodeIcon = icon ?? 'dot';
  const haloR = (r * (isMajor ? 3.2 : 2.7)).toFixed(2);
  const haloOp = Math.min(0.45, 0.32 * glowStrength).toFixed(2);
  const fx = x.toFixed(2);
  const fy = y.toFixed(2);

  let inner = '';
  if (kind === 'airport') {
    const s = Math.max(0.95, r * 0.28).toFixed(3);
    inner = `      <path d="${AIRPORT_SVG_PATH}" transform="translate(${fx}, ${fy}) rotate(-36) scale(${s})" fill="${coreColor}" stroke="${glowHex}" stroke-width="1.4" stroke-linejoin="round" />`;
  } else if (kind === 'station') {
    const half = r * 1.15;
    const inn = r * 0.68;
    inner = `      <rect x="${(x - half).toFixed(2)}" y="${(y - half).toFixed(2)}" width="${(half * 2).toFixed(2)}" height="${(half * 2).toFixed(2)}" rx="${(r * 0.42).toFixed(2)}" fill="${glowHex}" />
      <rect x="${(x - inn).toFixed(2)}" y="${(y - inn).toFixed(2)}" width="${(inn * 2).toFixed(2)}" height="${(inn * 2).toFixed(2)}" rx="${(r * 0.24).toFixed(2)}" fill="${coreColor}" />`;
  } else if (kind === 'port') {
    const o = r * 1.38;
    const i = r * 0.84;
    inner = `      <polygon points="${fx},${(y - o).toFixed(2)} ${(x + o).toFixed(2)},${fy} ${fx},${(y + o).toFixed(2)} ${(x - o).toFixed(2)},${fy}" fill="${glowHex}" />
      <polygon points="${fx},${(y - i).toFixed(2)} ${(x + i).toFixed(2)},${fy} ${fx},${(y + i).toFixed(2)} ${(x - i).toFixed(2)},${fy}" fill="${coreColor}" />`;
  } else if (kind === 'start') {
    inner = `      <circle cx="${fx}" cy="${fy}" r="${(r * 1.38).toFixed(2)}" fill="${bgColor}" stroke="${coreColor}" stroke-width="${Math.max(1.5, r * 0.42).toFixed(2)}" />
      <circle cx="${fx}" cy="${fy}" r="${(r * 0.52).toFixed(2)}" fill="${glowHex}" />`;
  } else if (kind === 'end') {
    inner = `      <circle cx="${fx}" cy="${fy}" r="${(r * 1.62).toFixed(2)}" fill="none" stroke="${glowHex}" stroke-width="1.25" opacity="0.85" />
      <circle cx="${fx}" cy="${fy}" r="${(r * 1.02).toFixed(2)}" fill="${glowHex}" />
      <circle cx="${fx}" cy="${fy}" r="${(r * 0.68).toFixed(2)}" fill="${coreColor}" />`;
  } else {
    inner = `      <circle cx="${fx}" cy="${fy}" r="${(r * 1.12).toFixed(2)}" fill="${glowHex}" />
      <circle cx="${fx}" cy="${fy}" r="${(r * 0.72).toFixed(2)}" fill="${coreColor}" />`;
  }

  return `    <g id="${idLabel}">
      <circle cx="${fx}" cy="${fy}" r="${haloR}" fill="${glowHex}" opacity="${haloOp}" filter="url(#routeGlow)" />
${inner}
    </g>`;
}
