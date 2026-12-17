import type maplibregl from 'maplibre-gl';
import type { AspectRatio, MapNode, Point2D, RouteEdge, RouteMode, StyleConfig } from '../types';
import { buildOrganicRoutePath } from './smoothing';
import {
  buildFontStack,
  DAY_PALETTE,
  getRouteDashArray,
  getRouteVisualColors,
  isLightColor,
  ROUTE_MODE_META,
} from '../presets/mapStyle';
import {
  computeTripStats,
  formatDistance,
  formatDistanceCompact,
  getEdgeDistanceKm,
} from './distance';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeCropRect(
  viewportW: number,
  viewportH: number,
  ratio: AspectRatio
): CropRect {
  if (ratio === 'free' || viewportW <= 0 || viewportH <= 0) {
    return { x: 0, y: 0, width: viewportW, height: viewportH };
  }
  const [rw, rh] = ratio.split(':').map(Number);
  const targetRatio = rw / rh;
  const padding = 44;
  const availW = Math.max(100, viewportW - padding * 2);
  const availH = Math.max(100, viewportH - padding * 2);

  let width = availW;
  let height = width / targetRatio;
  if (height > availH) {
    height = availH;
    width = height * targetRatio;
  }

  return {
    x: Math.round((viewportW - width) / 2),
    y: Math.round((viewportH - height) / 2),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStatsLine(
  nodes: MapNode[],
  routes: RouteEdge[],
  style: StyleConfig
): string {
  const stats = computeTripStats(nodes, routes, style.hud.daysOverride);
  const lang = style.hud.language;
  const parts: string[] = [];
  if (stats.totalDays > 0) {
    parts.push(lang === 'zh' ? `${stats.totalDays} 天` : `${stats.totalDays} DAYS`);
  }
  if (stats.totalDistanceKm > 0.05) {
    parts.push(formatDistance(stats.totalDistanceKm, lang));
  }
  if (stats.stopCount > 0) {
    parts.push(lang === 'zh' ? `${stats.stopCount} 站` : `${stats.stopCount} STOPS`);
  }
  return parts.join('  ·  ');
}

function getActiveModes(routes: RouteEdge[]): RouteMode[] {
  const order: RouteMode[] = ['transit', 'rail', 'walking', 'road', 'free-curve'];
  const present = new Set(routes.map((r) => r.mode));
  return order.filter((m) => present.has(m));
}

function getActiveDays(routes: RouteEdge[]): number[] {
  const set = new Set<number>();
  for (const r of routes) {
    if (r.day && r.day > 0) set.add(r.day);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Draw editorial Poster HUD onto Canvas 2D (in cropped coordinates 0..crop.width, 0..crop.height).
 */
function drawPosterHudCanvas(
  ctx: CanvasRenderingContext2D,
  title: string,
  nodes: MapNode[],
  routes: RouteEdge[],
  style: StyleConfig,
  cropW: number,
  cropH: number
) {
  const hud = style.hud;
  if (!hud.showPosterHud) return;

  const lightBg = isLightColor(style.basemapLandColor);
  const textMain = style.labelColor;
  const textMuted = lightBg ? 'rgba(40,36,32,0.65)' : 'rgba(240,239,234,0.62)';
  const accent = style.routeColor;
  const halo = lightBg ? 'rgba(239,236,230,0.88)' : 'rgba(8,8,10,0.82)';

  const padX = 28;
  const padY = 26;
  const isRight = hud.corner === 'top-right' || hud.corner === 'bottom-right';
  const isBottom = hud.corner === 'bottom-left' || hud.corner === 'bottom-right';
  const anchorX = isRight ? cropW - padX : padX;

  const statsLine = hud.showStats ? buildStatsLine(nodes, routes, style) : '';
  const metaSub = [hud.subtitle.trim(), hud.dateRange.trim()].filter(Boolean).join('  ·  ');

  const activeDays = hud.colorByDay ? getActiveDays(routes) : [];
  const activeModes = !hud.colorByDay && hud.differentiateModes ? getActiveModes(routes) : [];
  const hasLegend = hud.showLegend && (activeDays.length > 0 || activeModes.length > 0);

  // Pre-wrap legend rows so multi-day trips (up to 20 days) never clip off canvas
  type LegendEntry = { label: string; color: string; dash?: number[]; width: number };
  const legendRows: LegendEntry[][] = [];
  const maxLegendW = Math.max(180, Math.min(360, cropW - padX * 2));

  if (hasLegend) {
    const rawItems =
      activeDays.length > 0
        ? activeDays.map((d) => ({
            label: hud.language === 'zh' ? `第${d}天` : `Day ${d}`,
            color: DAY_PALETTE[(d - 1) % DAY_PALETTE.length].stroke,
            dash: undefined as number[] | undefined,
          }))
        : activeModes.map((m) => ({
            label:
              hud.language === 'zh'
                ? ROUTE_MODE_META[m].shortLabel
                : ROUTE_MODE_META[m].enLabel,
            color: style.routeColor,
            dash: getRouteDashArray(m, true),
          }));

    ctx.save();
    ctx.font = `400 11px ${buildFontStack(style.fontFamily)}`;
    let currentRow: LegendEntry[] = [];
    let rowW = 0;
    for (const it of rawItems) {
      const w = 22 + ctx.measureText(it.label).width + 14;
      if (currentRow.length > 0 && rowW + w - 14 > maxLegendW) {
        legendRows.push(currentRow);
        currentRow = [];
        rowW = 0;
      }
      currentRow.push({ ...it, width: w });
      rowW += w;
    }
    if (currentRow.length > 0) legendRows.push(currentRow);
    ctx.restore();
  }

  // Estimate block height to position cleanly at top or bottom
  let blockH = 26; // title
  if (metaSub) blockH += 18;
  if (statsLine) blockH += 22;
  if (legendRows.length > 0) blockH += 6 + legendRows.length * 18;

  let curY = isBottom ? cropH - padY - blockH : padY;

  ctx.save();
  ctx.textAlign = isRight ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';

  const drawCrispText = (text: string, x: number, y: number, font: string, color: string) => {
    ctx.font = font;
    ctx.strokeStyle = halo;
    ctx.lineWidth = 3.5;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  // Title
  drawCrispText(
    title || '旅行路线',
    anchorX,
    curY,
    `500 22px ${buildFontStack(style.fontFamily)}`,
    textMain
  );
  curY += 28;

  // Subtitle + Date range
  if (metaSub) {
    drawCrispText(
      metaSub,
      anchorX,
      curY,
      `400 10.5px "Fraunces Soft", -apple-system, sans-serif`,
      textMuted
    );
    curY += 18;
  }

  // Stats summary (Days · Distance · Stops)
  if (statsLine) {
    drawCrispText(
      statsLine,
      anchorX,
      curY,
      `400 12.5px ${buildFontStack(style.fontFamily)}`,
      accent
    );
    curY += 22;
  }

  // Minimalist legend rows (Days or Modes)
  if (legendRows.length > 0) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let ly = curY + 7;
    for (const row of legendRows) {
      const totalW = row.reduce((a, b) => a + b.width, 0) - 14;
      let lx = isRight ? anchorX - totalW : anchorX;
      for (const it of row) {
        ctx.save();
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        if (it.dash) ctx.setLineDash(it.dash);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + 16, ly);
        ctx.stroke();
        ctx.restore();

        drawCrispText(
          it.label,
          lx + 21,
          ly,
          `400 11px ${buildFontStack(style.fontFamily)}`,
          textMuted
        );
        lx += it.width;
      }
      ly += 18;
    }
  }

  ctx.restore();
}

/**
 * High-resolution PNG export (2x/3x/4x) with multi-modal styles, per-day tint,
 * optional per-route distance pills, and Poster HUD.
 */
export async function exportHighResPng(params: {
  map: maplibregl.Map;
  title: string;
  nodes: MapNode[];
  routes: RouteEdge[];
  style: StyleConfig;
  crop: CropRect;
  scale: number;
  filename: string;
}): Promise<void> {
  const { map, title, nodes, routes, style, crop, scale, filename } = params;

  await Promise.allSettled([
    document.fonts.load(`400 ${style.majorFontSize}px "${style.fontFamily}"`),
    document.fonts.load(`400 ${style.minorFontSize}px "${style.fontFamily}"`),
    document.fonts.ready,
  ]);

  await new Promise<void>((resolve) => {
    map.once('render', () => resolve());
    map.triggerRepaint();
  });

  const glCanvas = map.getCanvas();
  const mapRect = glCanvas.getBoundingClientRect();
  const glScaleX = glCanvas.width / mapRect.width;
  const glScaleY = glCanvas.height / mapRect.height;

  const outW = Math.round(crop.width * scale);
  const outH = Math.round(crop.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // 1. Cropped WebGL basemap
  ctx.fillStyle = style.basemapWaterColor;
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    glCanvas,
    crop.x * glScaleX,
    crop.y * glScaleY,
    crop.width * glScaleX,
    crop.height * glScaleY,
    0,
    0,
    outW,
    outH
  );

  ctx.save();
  ctx.scale(scale, scale);

  // World-to-cropped coordinate transform
  ctx.save();
  ctx.translate(-crop.x, -crop.y);

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const project = (coord: [number, number]): Point2D => {
    const p = map.project(coord);
    return [p.x, p.y];
  };

  const builtEntries: Array<{
    edge: RouteEdge;
    path: Path2D;
    midpoint: Point2D;
    colors: { stroke: string; glow: string };
    dash?: number[];
    distKm: number;
  }> = [];

  for (const edge of routes) {
    const from = nodeMap.get(edge.fromId);
    const to = nodeMap.get(edge.toId);
    if (!from || !to) continue;
    const built = buildOrganicRoutePath(
      edge,
      [from.lng, from.lat],
      [to.lng, to.lat],
      style.smoothness,
      project
    );
    if (!built.svgPath) continue;
    builtEntries.push({
      edge,
      path: new Path2D(built.svgPath),
      midpoint: built.midpoint,
      colors: getRouteVisualColors(style, edge.day),
      dash: getRouteDashArray(edge.mode, style.hud.differentiateModes),
      distKm: getEdgeDistanceKm(edge, nodeMap),
    });
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 2. Routes glow & core
  for (const item of builtEntries) {
    if (style.routeGlowStrength > 0.02) {
      ctx.save();
      ctx.strokeStyle = item.colors.glow;
      ctx.globalAlpha = Math.min(0.45, 0.28 * style.routeGlowStrength);
      ctx.lineWidth = style.routeWidth * 2.5;
      ctx.shadowColor = item.colors.glow;
      ctx.shadowBlur = 11 * style.routeGlowStrength * scale;
      if (item.dash) ctx.setLineDash(item.dash);
      ctx.stroke(item.path);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = item.colors.glow;
      ctx.globalAlpha = Math.min(0.75, 0.45 * style.routeGlowStrength);
      ctx.lineWidth = style.routeWidth * 1.3;
      ctx.shadowColor = item.colors.glow;
      ctx.shadowBlur = 4.5 * style.routeGlowStrength * scale;
      if (item.dash) ctx.setLineDash(item.dash);
      ctx.stroke(item.path);
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = item.colors.stroke;
    ctx.lineWidth = style.routeWidth;
    if (item.dash) ctx.setLineDash(item.dash);
    ctx.stroke(item.path);
    ctx.restore();
  }

  const lightBg = isLightColor(style.basemapLandColor);
  const haloColor = lightBg ? 'rgba(239, 236, 230, 0.88)' : 'rgba(10, 10, 12, 0.84)';

  // Optional subtle per-route distance tags
  if (style.hud.showRouteDistances) {
    for (const item of builtEntries) {
      const txt = formatDistanceCompact(item.distKm);
      if (!txt) continue;
      ctx.save();
      ctx.font = `400 10px "Fraunces Soft", -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = haloColor;
      ctx.strokeText(txt, item.midpoint[0], item.midpoint[1] - 8);
      ctx.fillStyle = item.colors.stroke;
      ctx.globalAlpha = 0.85;
      ctx.fillText(txt, item.midpoint[0], item.midpoint[1] - 8);
      ctx.restore();
    }
  }

  // 3. Glowing destination nodes
  const sortedNodes = [...nodes].sort(
    (a, b) => (a.tier === 'major' ? 1 : -1) - (b.tier === 'major' ? 1 : -1)
  );
  for (const node of sortedNodes) {
    const [x, y] = project([node.lng, node.lat]);
    const isMajor = node.tier === 'major';
    const r = isMajor ? style.majorDotRadius : style.minorDotRadius;
    const nodeColors = getRouteVisualColors(style, node.day);
    const glowHex = style.hud.colorByDay && node.day ? nodeColors.glow : style.nodeGlowColor;

    const haloR = r * (isMajor ? 3.2 : 2.7);
    const grad = ctx.createRadialGradient(x, y, r * 0.4, x, y, haloR);
    grad.addColorStop(0, glowHex);
    grad.addColorStop(0.42, `${glowHex}AA`);
    grad.addColorStop(1, `${glowHex}00`);
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.45 + 0.55 * style.routeGlowStrength);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = glowHex;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = style.nodeCoreColor;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Typography labels
  for (const node of sortedNodes) {
    const [x, y] = project([node.lng, node.lat]);
    const isMajor = node.tier === 'major';
    const fontSize = isMajor ? style.majorFontSize : style.minorFontSize;
    const lx = x + node.labelOffset[0];
    const ly = y + node.labelOffset[1];

    ctx.save();
    ctx.font = `400 ${fontSize}px ${buildFontStack(style.fontFamily)}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign =
      node.labelAnchor === 'start' ? 'left' : node.labelAnchor === 'end' ? 'right' : 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = isMajor ? 4.2 : 3.4;
    ctx.strokeStyle = haloColor;
    ctx.strokeText(node.name, lx, ly);

    ctx.fillStyle = style.labelColor;
    ctx.fillText(node.name, lx, ly);
    ctx.restore();
  }

  ctx.restore(); // back to cropped 0..cropW, 0..cropH

  // 5. Editorial Poster HUD inside the crop frame
  drawPosterHudCanvas(ctx, title, nodes, routes, style, crop.width, crop.height);

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  if (!blob) throw new Error('Failed to encode PNG');
  downloadBlob(blob, filename);
}

/**
 * Layered Figma / Illustrator SVG exporter (includes semantic Route/Node/Label/HUD layers).
 */
export async function exportLayeredSvg(params: {
  map: maplibregl.Map;
  title: string;
  nodes: MapNode[];
  routes: RouteEdge[];
  style: StyleConfig;
  crop: CropRect;
  includeBasemap: boolean;
  filename: string;
}): Promise<void> {
  const { map, title, nodes, routes, style, crop, includeBasemap, filename } = params;

  let basemapDataUrl = '';
  if (includeBasemap) {
    await new Promise<void>((resolve) => {
      map.once('render', () => resolve());
      map.triggerRepaint();
    });
    const glCanvas = map.getCanvas();
    const mapRect = glCanvas.getBoundingClientRect();
    const glScaleX = glCanvas.width / mapRect.width;
    const glScaleY = glCanvas.height / mapRect.height;

    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.round(crop.width * 2);
    bgCanvas.height = Math.round(crop.height * 2);
    const ctx = bgCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = style.basemapWaterColor;
      ctx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
      ctx.drawImage(
        glCanvas,
        crop.x * glScaleX,
        crop.y * glScaleY,
        crop.width * glScaleX,
        crop.height * glScaleY,
        0,
        0,
        bgCanvas.width,
        bgCanvas.height
      );
      basemapDataUrl = bgCanvas.toDataURL('image/png');
    }
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const projectCropped = (coord: [number, number]): Point2D => {
    const p = map.project(coord);
    return [p.x - crop.x, p.y - crop.y];
  };

  const builtRoutes: Array<{
    id: string;
    label: string;
    d: string;
    midpoint: Point2D;
    stroke: string;
    glow: string;
    dash?: string;
    distText: string;
  }> = [];

  for (const edge of routes) {
    const from = nodeMap.get(edge.fromId);
    const to = nodeMap.get(edge.toId);
    if (!from || !to) continue;
    const built = buildOrganicRoutePath(
      edge,
      [from.lng, from.lat],
      [to.lng, to.lat],
      style.smoothness,
      projectCropped
    );
    if (!built.svgPath) continue;
    const colors = getRouteVisualColors(style, edge.day);
    const dashArr = getRouteDashArray(edge.mode, style.hud.differentiateModes);
    builtRoutes.push({
      id: edge.id,
      label: `${from.name}-${to.name}`,
      d: built.svgPath,
      midpoint: built.midpoint,
      stroke: colors.stroke,
      glow: colors.glow,
      dash: dashArr ? dashArr.join(' ') : undefined,
      distText: formatDistanceCompact(getEdgeDistanceKm(edge, nodeMap)),
    });
  }

  const lightBg = isLightColor(style.basemapLandColor);
  const haloColor = lightBg ? '#EFECE6' : '#0A0A0C';
  const fontStack = escapeXml(buildFontStack(style.fontFamily));
  const glowStd = (3.6 * Math.max(0.2, style.routeGlowStrength)).toFixed(2);
  const minorNodes = nodes.filter((n) => n.tier === 'minor');
  const majorNodes = nodes.filter((n) => n.tier === 'major');

  const renderNodeSvg = (n: MapNode) => {
    const [x, y] = projectCropped([n.lng, n.lat]);
    const isMajor = n.tier === 'major';
    const r = isMajor ? style.majorDotRadius : style.minorDotRadius;
    const haloR = (r * (isMajor ? 3.2 : 2.7)).toFixed(2);
    const colors = getRouteVisualColors(style, n.day);
    const glowHex = style.hud.colorByDay && n.day ? colors.glow : style.nodeGlowColor;
    return `    <g id="node-${escapeXml(n.name)}">
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${haloR}" fill="${glowHex}" opacity="${Math.min(0.45, 0.32 * style.routeGlowStrength).toFixed(2)}" filter="url(#routeGlow)" />
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * 1.12).toFixed(2)}" fill="${glowHex}" />
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * 0.72).toFixed(2)}" fill="${style.nodeCoreColor}" />
    </g>`;
  };

  const renderLabelSvg = (n: MapNode) => {
    const [x, y] = projectCropped([n.lng, n.lat]);
    const isMajor = n.tier === 'major';
    const fontSize = isMajor ? style.majorFontSize : style.minorFontSize;
    const lx = (x + n.labelOffset[0]).toFixed(2);
    const ly = (y + n.labelOffset[1]).toFixed(2);
    return `    <text x="${lx}" y="${ly}" font-family="${fontStack}" font-size="${fontSize}" fill="${style.labelColor}" text-anchor="${n.labelAnchor}" dominant-baseline="central" paint-order="stroke" stroke="${haloColor}" stroke-width="${isMajor ? 3.8 : 3.0}" stroke-linejoin="round">${escapeXml(n.name)}</text>`;
  };

  // Poster HUD SVG layer
  let hudSvg = '';
  if (style.hud.showPosterHud) {
    const isRight = style.hud.corner === 'top-right' || style.hud.corner === 'bottom-right';
    const isBottom = style.hud.corner === 'bottom-left' || style.hud.corner === 'bottom-right';
    const anchorX = isRight ? crop.width - 28 : 28;
    const textAnchor = isRight ? 'end' : 'start';
    const metaSub = [style.hud.subtitle.trim(), style.hud.dateRange.trim()]
      .filter(Boolean)
      .join('  ·  ');
    const statsLine = style.hud.showStats ? buildStatsLine(nodes, routes, style) : '';
    const baseY = isBottom ? crop.height - 76 : 36;
    const mutedFill = lightBg ? '#4A453F' : '#A8A6A0';

    hudSvg = `  <g id="Poster_HUD">
    <text x="${anchorX}" y="${baseY}" font-family="${fontStack}" font-size="22" font-weight="500" fill="${style.labelColor}" text-anchor="${textAnchor}" paint-order="stroke" stroke="${haloColor}" stroke-width="3.5">${escapeXml(title || '旅行路线')}</text>
${
  metaSub
    ? `    <text x="${anchorX}" y="${baseY + 20}" font-family="Fraunces Soft, sans-serif" font-size="10.5" fill="${mutedFill}" text-anchor="${textAnchor}" paint-order="stroke" stroke="${haloColor}" stroke-width="3">${escapeXml(metaSub)}</text>`
    : ''
}
${
  statsLine
    ? `    <text x="${anchorX}" y="${baseY + (metaSub ? 40 : 22)}" font-family="${fontStack}" font-size="12.5" fill="${style.routeColor}" text-anchor="${textAnchor}" paint-order="stroke" stroke="${haloColor}" stroke-width="3">${escapeXml(statsLine)}</text>`
    : ''
}
  </g>`;
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${crop.width}" height="${crop.height}" viewBox="0 0 ${crop.width} ${crop.height}">
  <defs>
    <filter id="routeGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="${glowStd}" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
${
  includeBasemap && basemapDataUrl
    ? `  <g id="Basemap">
    <image x="0" y="0" width="${crop.width}" height="${crop.height}" href="${basemapDataUrl}" preserveAspectRatio="none" />
  </g>`
    : `  <g id="Background">
    <rect width="${crop.width}" height="${crop.height}" fill="${style.basemapWaterColor}" />
  </g>`
}
  <g id="Routes_Glow" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${Math.min(0.65, 0.45 * style.routeGlowStrength).toFixed(2)}" filter="url(#routeGlow)">
${builtRoutes
  .map(
    (r) =>
      `    <path id="glow-${escapeXml(r.label)}" d="${r.d}" stroke="${r.glow}" stroke-width="${(
        style.routeWidth * 2.1
      ).toFixed(2)}"${r.dash ? ` stroke-dasharray="${r.dash}"` : ''} />`
  )
  .join('\n')}
  </g>
  <g id="Routes_Core" fill="none" stroke-linecap="round" stroke-linejoin="round">
${builtRoutes
  .map(
    (r) =>
      `    <path id="route-${escapeXml(r.label)}" d="${r.d}" stroke="${r.stroke}" stroke-width="${style.routeWidth.toFixed(2)}"${r.dash ? ` stroke-dasharray="${r.dash}"` : ''} />`
  )
  .join('\n')}
  </g>
${
  style.hud.showRouteDistances
    ? `  <g id="Route_Distances">
${builtRoutes
  .filter((r) => r.distText)
  .map(
    (r) =>
      `    <text x="${r.midpoint[0].toFixed(2)}" y="${(r.midpoint[1] - 8).toFixed(
        2
      )}" font-family="Fraunces Soft, sans-serif" font-size="10" fill="${r.stroke}" text-anchor="middle" paint-order="stroke" stroke="${haloColor}" stroke-width="3">${escapeXml(
        r.distText
      )}</text>`
  )
  .join('\n')}
  </g>`
    : ''
}
  <g id="Nodes_Minor">
${minorNodes.map(renderNodeSvg).join('\n')}
  </g>
  <g id="Nodes_Major">
${majorNodes.map(renderNodeSvg).join('\n')}
  </g>
  <g id="Labels_Minor">
${minorNodes.map(renderLabelSvg).join('\n')}
  </g>
  <g id="Labels_Major">
${majorNodes.map(renderLabelSvg).join('\n')}
  </g>
${hudSvg}
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, filename);
}
