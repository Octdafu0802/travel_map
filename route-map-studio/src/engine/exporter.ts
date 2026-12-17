import type maplibregl from 'maplibre-gl';
import type { AspectRatio, MapNode, Point2D, RouteEdge, StyleConfig } from '../types';
import { buildOrganicRoutePath } from './smoothing';
import { buildFontStack } from '../presets/mapStyle';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Compute centered crop frame in CSS pixels inside the map viewport.
 */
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
  const padding = 36;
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

function isLightHex(hex: string): boolean {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

/**
 * Trigger a crisp high-resolution PNG export (default 2x or 3x scale) matching
 * the exact crop frame, MapLibre WebGL basemap, glowing organic curves, nodes, and Irohamaru font.
 */
export async function exportHighResPng(params: {
  map: maplibregl.Map;
  nodes: MapNode[];
  routes: RouteEdge[];
  style: StyleConfig;
  crop: CropRect;
  scale: number;
  filename: string;
}): Promise<void> {
  const { map, nodes, routes, style, crop, scale, filename } = params;

  // Ensure selected font face is loaded & WebGL buffer is fresh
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

  // 1. Draw cropped WebGL basemap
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

  // Coordinate transform from map CSS px to output cropped canvas px
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-crop.x, -crop.y);

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const project = (coord: [number, number]): Point2D => {
    const p = map.project(coord);
    return [p.x, p.y];
  };

  // 2. Draw organic routes (multi-pass warm glow + crisp core)
  const paths: Path2D[] = [];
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
    if (built.svgPath) paths.push(new Path2D(built.svgPath));
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (style.routeGlowStrength > 0.02) {
    // Wide ambient bloom
    ctx.save();
    ctx.strokeStyle = style.routeGlowColor;
    ctx.globalAlpha = Math.min(0.45, 0.28 * style.routeGlowStrength);
    ctx.lineWidth = style.routeWidth * 2.6;
    ctx.shadowColor = style.routeGlowColor;
    ctx.shadowBlur = 12 * style.routeGlowStrength * scale;
    for (const p of paths) ctx.stroke(p);
    ctx.restore();

    // Tight inner warm glow
    ctx.save();
    ctx.strokeStyle = style.routeGlowColor;
    ctx.globalAlpha = Math.min(0.75, 0.48 * style.routeGlowStrength);
    ctx.lineWidth = style.routeWidth * 1.35;
    ctx.shadowColor = style.routeGlowColor;
    ctx.shadowBlur = 5 * style.routeGlowStrength * scale;
    for (const p of paths) ctx.stroke(p);
    ctx.restore();
  }

  // Crisp core curve
  ctx.save();
  ctx.strokeStyle = style.routeColor;
  ctx.lineWidth = style.routeWidth;
  for (const p of paths) ctx.stroke(p);
  ctx.restore();

  // 3. Draw glowing destination nodes (minor first, major on top)
  const sortedNodes = [...nodes].sort((a, b) => (a.tier === 'major' ? 1 : -1) - (b.tier === 'major' ? 1 : -1));
  for (const node of sortedNodes) {
    const [x, y] = project([node.lng, node.lat]);
    const isMajor = node.tier === 'major';
    const r = isMajor ? style.majorDotRadius : style.minorDotRadius;

    // Outer radial glow halo
    const haloR = r * (isMajor ? 3.2 : 2.7);
    const grad = ctx.createRadialGradient(x, y, r * 0.4, x, y, haloR);
    grad.addColorStop(0, style.nodeGlowColor);
    grad.addColorStop(0.42, `${style.nodeGlowColor}AA`);
    grad.addColorStop(1, `${style.nodeGlowColor}00`);
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.45 + 0.55 * style.routeGlowStrength);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Warm ring around bright core
    ctx.save();
    ctx.fillStyle = style.nodeGlowColor;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Crisp bright center core
    ctx.fillStyle = style.nodeCoreColor;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Draw typography labels with subtle halo
  const lightBg = isLightHex(style.basemapLandColor);
  const haloColor = lightBg ? 'rgba(239, 236, 230, 0.85)' : 'rgba(10, 10, 12, 0.82)';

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

    // Subtle dark halo so label stays crisp over road network
    ctx.lineJoin = 'round';
    ctx.lineWidth = isMajor ? 4.2 : 3.4;
    ctx.strokeStyle = haloColor;
    ctx.strokeText(node.name, lx, ly);

    ctx.fillStyle = style.labelColor;
    ctx.fillText(node.name, lx, ly);
    ctx.restore();
  }

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  if (!blob) throw new Error('Failed to encode PNG');
  downloadBlob(blob, filename);
}

/**
 * Export a Figma / Illustrator ready layered SVG with clean cubic Bezier routes,
 * semantic layer groups, glowing filters, editable Irohamaru text, and optional
 * embedded cropped basemap raster for instant visual alignment.
 */
export async function exportLayeredSvg(params: {
  map: maplibregl.Map;
  nodes: MapNode[];
  routes: RouteEdge[];
  style: StyleConfig;
  crop: CropRect;
  includeBasemap: boolean;
  filename: string;
}): Promise<void> {
  const { map, nodes, routes, style, crop, includeBasemap, filename } = params;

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

  const builtRoutes: Array<{ id: string; label: string; d: string }> = [];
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
    if (built.svgPath) {
      builtRoutes.push({
        id: edge.id,
        label: `${from.name}-${to.name}`,
        d: built.svgPath,
      });
    }
  }

  const lightBg = isLightHex(style.basemapLandColor);
  const haloColor = lightBg ? '#EFECE6' : '#0A0A0C';
  const glowStd = (3.8 * Math.max(0.2, style.routeGlowStrength)).toFixed(2);
  const minorNodes = nodes.filter((n) => n.tier === 'minor');
  const majorNodes = nodes.filter((n) => n.tier === 'major');

  const renderNodeSvg = (n: MapNode) => {
    const [x, y] = projectCropped([n.lng, n.lat]);
    const isMajor = n.tier === 'major';
    const r = isMajor ? style.majorDotRadius : style.minorDotRadius;
    const haloR = (r * (isMajor ? 3.2 : 2.7)).toFixed(2);
    return `    <g id="node-${escapeXml(n.name)}">
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${haloR}" fill="url(#nodeGlowGrad)" opacity="${Math.min(1, 0.45 + 0.55 * style.routeGlowStrength).toFixed(2)}" />
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * 1.12).toFixed(2)}" fill="${style.nodeGlowColor}" />
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * 0.72).toFixed(2)}" fill="${style.nodeCoreColor}" />
    </g>`;
  };

  const renderLabelSvg = (n: MapNode) => {
    const [x, y] = projectCropped([n.lng, n.lat]);
    const isMajor = n.tier === 'major';
    const fontSize = isMajor ? style.majorFontSize : style.minorFontSize;
    const lx = (x + n.labelOffset[0]).toFixed(2);
    const ly = (y + n.labelOffset[1]).toFixed(2);
    return `    <text x="${lx}" y="${ly}" font-family="${escapeXml(buildFontStack(style.fontFamily))}" font-size="${fontSize}" fill="${style.labelColor}" text-anchor="${n.labelAnchor}" dominant-baseline="central" paint-order="stroke" stroke="${haloColor}" stroke-width="${isMajor ? 3.8 : 3.0}" stroke-linejoin="round">${escapeXml(n.name)}</text>`;
  };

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
    <radialGradient id="nodeGlowGrad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${style.nodeGlowColor}" stop-opacity="1" />
      <stop offset="45%" stop-color="${style.nodeGlowColor}" stop-opacity="0.55" />
      <stop offset="100%" stop-color="${style.nodeGlowColor}" stop-opacity="0" />
    </radialGradient>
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
  <g id="Routes_Glow" fill="none" stroke="${style.routeGlowColor}" stroke-width="${(style.routeWidth * 2.1).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${Math.min(0.65, 0.45 * style.routeGlowStrength).toFixed(2)}" filter="url(#routeGlow)">
${builtRoutes.map((r) => `    <path id="glow-${escapeXml(r.label)}" d="${r.d}" />`).join('\n')}
  </g>
  <g id="Routes_Core" fill="none" stroke="${style.routeColor}" stroke-width="${style.routeWidth.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">
${builtRoutes.map((r) => `    <path id="route-${escapeXml(r.label)}" d="${r.d}" />`).join('\n')}
  </g>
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
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, filename);
}
