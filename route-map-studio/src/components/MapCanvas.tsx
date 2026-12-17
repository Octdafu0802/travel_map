import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  MousePointer2,
  MapPinPlus,
  Spline,
  Route,
  Sparkles,
  Crosshair,
} from 'lucide-react';
import type {
  LngLat,
  MapNode,
  Point2D,
  RouteEdge,
  RouteMode,
  StyleConfig,
  ToolMode,
} from '../types';
import { buildFontStack, createBasemapStyle } from '../presets/mapStyle';
import { buildOrganicRoutePath, findInsertIndexForViaPoint } from '../engine/smoothing';
import { computeCropRect, type CropRect } from '../engine/exporter';

interface MapCanvasProps {
  nodes: MapNode[];
  routes: RouteEdge[];
  styleConfig: StyleConfig;
  initialViewport: { center: LngLat; zoom: number };
  toolMode: ToolMode;
  setToolMode: (m: ToolMode) => void;
  defaultRouteMode: RouteMode;
  setDefaultRouteMode: (m: RouteMode) => void;
  selectedNodeId: string | null;
  selectedRouteId: string | null;
  connectFromId: string | null;
  onSelectNode: (id: string | null) => void;
  onSelectRoute: (id: string | null) => void;
  onMapClickAddNode: (lng: number, lat: number) => void;
  onNodeClickInConnectMode: (nodeId: string) => void;
  onUpdateNodePos: (nodeId: string, lng: number, lat: number, commit: boolean) => void;
  onUpdateNodeLabelOffset: (
    nodeId: string,
    offset: [number, number],
    anchor: 'start' | 'middle' | 'end'
  ) => void;
  onInsertViaPoint: (routeId: string, insertIndex: number, lngLat: LngLat) => void;
  onMoveViaPoint: (routeId: string, viaIndex: number, lngLat: LngLat, commit: boolean) => void;
  onRemoveViaPoint: (routeId: string, viaIndex: number) => void;
  onViewportChange: (center: LngLat, zoom: number) => void;
  onMapReady: (map: maplibregl.Map | null) => void;
  onCropRectChange: (rect: CropRect) => void;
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

type DragState =
  | { type: 'label'; nodeId: string; startX: number; startY: number; origOffset: [number, number] }
  | { type: 'node'; nodeId: string; moved: boolean }
  | { type: 'via'; routeId: string; viaIndex: number; moved: boolean }
  | null;

export const MapCanvas: React.FC<MapCanvasProps> = ({
  nodes,
  routes,
  styleConfig,
  initialViewport,
  toolMode,
  setToolMode,
  defaultRouteMode,
  setDefaultRouteMode,
  selectedNodeId,
  selectedRouteId,
  connectFromId,
  onSelectNode,
  onSelectRoute,
  onMapClickAddNode,
  onNodeClickInConnectMode,
  onUpdateNodePos,
  onUpdateNodeLabelOffset,
  onInsertViaPoint,
  onMoveViaPoint,
  onRemoveViaPoint,
  onViewportChange,
  onMapReady,
  onCropRectChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapTick, setMapTick] = useState(0);
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 800 });
  const [mousePos, setMousePos] = useState<Point2D | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const dragRef = useRef<DragState>(null);

  // Track structural style key to avoid unnecessary setStyle reloads
  const styleStructureKey = `${styleConfig.basemapProvider}|${styleConfig.mapboxToken}|${styleConfig.showReferenceLabels}`;
  const prevStructureKeyRef = useRef<string>(styleStructureKey);

  // Initialize MapLibre GL map
  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: createBasemapStyle(styleConfig),
      center: initialViewport.center,
      zoom: initialViewport.zoom,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      // Required for crisp WebGL canvas export
      preserveDrawingBuffer: true,
      antialias: true,
    } as any);

    mapRef.current = map;
    onMapReady(map);

    const handleMove = () => {
      setMapTick((t) => t + 1);
    };

    const handleMoveEnd = () => {
      const c = map.getCenter();
      onViewportChange([c.lng, c.lat], map.getZoom());
    };

    map.on('move', handleMove);
    map.on('zoom', handleMove);
    map.on('resize', handleMove);
    map.on('load', handleMove);
    map.on('moveend', handleMoveEnd);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setViewportSize({ width, height });
      map.resize();
      setMapTick((t) => t + 1);
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      onMapReady(null);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update basemap style dynamically (fast paint updates vs structural reload)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (prevStructureKeyRef.current !== styleStructureKey) {
      prevStructureKeyRef.current = styleStructureKey;
      map.setStyle(createBasemapStyle(styleConfig));
      return;
    }

    if (!map.isStyleLoaded()) return;

    const fullStyle = createBasemapStyle(styleConfig);
    for (const layer of fullStyle.layers) {
      if (!map.getLayer(layer.id) || !('paint' in layer) || !layer.paint) continue;
      for (const [prop, val] of Object.entries(layer.paint)) {
        try {
          map.setPaintProperty(layer.id, prop, val as any);
        } catch {
          // ignore if property isn't applicable
        }
      }
    }
  }, [
    styleStructureKey,
    styleConfig.basemapLandColor,
    styleConfig.basemapWaterColor,
    styleConfig.basemapRoadOpacity,
    styleConfig.basemapBoundaryOpacity,
    styleConfig,
  ]);

  // Keep crop rectangle synced with viewport & aspect ratio
  const cropRect = useMemo(
    () => computeCropRect(viewportSize.width, viewportSize.height, styleConfig.aspectRatio),
    [viewportSize.width, viewportSize.height, styleConfig.aspectRatio]
  );

  useEffect(() => {
    onCropRectChange(cropRect);
  }, [cropRect, onCropRectChange]);

  // Project helper
  const project = useCallback(
    (coord: LngLat): Point2D => {
      const map = mapRef.current;
      if (!map) return [0, 0];
      const p = map.project(coord);
      return [p.x, p.y];
    },
    // mapTick ensures fresh projection on pan/zoom
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mapTick]
  );

  // Compute projected nodes & organic SVG paths
  const nodePositions = useMemo(() => {
    const m = new Map<string, Point2D>();
    for (const n of nodes) {
      m.set(n.id, project([n.lng, n.lat]));
    }
    return m;
  }, [nodes, project]);

  const builtRoutes = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return routes
      .map((edge) => {
        const from = nodeMap.get(edge.fromId);
        const to = nodeMap.get(edge.toId);
        if (!from || !to) return null;
        const built = buildOrganicRoutePath(
          edge,
          [from.lng, from.lat],
          [to.lng, to.lat],
          styleConfig.smoothness,
          project
        );
        return {
          edge,
          from,
          to,
          ...built,
        };
      })
      .filter(Boolean) as Array<{
      edge: RouteEdge;
      from: MapNode;
      to: MapNode;
      svgPath: string;
      controlPoints: Point2D[];
      midpoint: Point2D;
    }>;
  }, [routes, nodes, styleConfig.smoothness, project]);

  // Map click handler for adding nodes or deselecting
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      if (toolMode === 'add-node') {
        onMapClickAddNode(e.lngLat.lng, e.lngLat.lat);
      } else if (toolMode === 'select') {
        onSelectNode(null);
        onSelectRoute(null);
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [toolMode, onMapClickAddNode, onSelectNode, onSelectRoute]);

  // Global pointer move / up for dragging labels, nodes, and via-points
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const container = containerRef.current;
      const map = mapRef.current;
      if (!container || !map) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setMousePos([x, y]);

      const drag = dragRef.current;
      if (!drag) return;

      if (drag.type === 'label') {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        const nx = Math.round(drag.origOffset[0] + dx);
        const ny = Math.round(drag.origOffset[1] + dy);
        const anchor: 'start' | 'middle' | 'end' =
          nx > 6 ? 'start' : nx < -6 ? 'end' : 'middle';
        onUpdateNodeLabelOffset(drag.nodeId, [nx, ny], anchor);
      } else if (drag.type === 'node') {
        drag.moved = true;
        const lngLat = map.unproject([x, y]);
        onUpdateNodePos(drag.nodeId, lngLat.lng, lngLat.lat, false);
      } else if (drag.type === 'via') {
        drag.moved = true;
        const lngLat = map.unproject([x, y]);
        onMoveViaPoint(drag.routeId, drag.viaIndex, [lngLat.lng, lngLat.lat], false);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;

      const container = containerRef.current;
      const map = mapRef.current;
      if (map) map.dragPan.enable();

      if (!container || !map) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (drag.type === 'node' && drag.moved) {
        const lngLat = map.unproject([x, y]);
        onUpdateNodePos(drag.nodeId, lngLat.lng, lngLat.lat, true);
      } else if (drag.type === 'via' && drag.moved) {
        const lngLat = map.unproject([x, y]);
        onMoveViaPoint(drag.routeId, drag.viaIndex, [lngLat.lng, lngLat.lat], true);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onUpdateNodeLabelOffset, onUpdateNodePos, onMoveViaPoint]);

  const lightBg = isLightHex(styleConfig.basemapLandColor);
  const labelHaloColor = lightBg ? 'rgba(239,236,230,0.88)' : 'rgba(10,10,12,0.82)';

  const sortedNodes = useMemo(
    () =>
      [...nodes].sort((a, b) => (a.tier === 'major' ? 1 : -1) - (b.tier === 'major' ? 1 : -1)),
    [nodes]
  );

  const connectOriginPx = connectFromId ? nodePositions.get(connectFromId) : null;

  const handleRouteDoubleClick = (
    e: React.MouseEvent,
    edge: RouteEdge,
    from: MapNode,
    to: MapNode
  ) => {
    e.stopPropagation();
    const container = containerRef.current;
    const map = mapRef.current;
    if (!container || !map) return;
    const rect = container.getBoundingClientRect();
    const clickPx: Point2D = [e.clientX - rect.left, e.clientY - rect.top];
    const fromPx = project([from.lng, from.lat]);
    const toPx = project([to.lng, to.lat]);
    const viaPxs = edge.viaPoints.map(project);
    const insertIdx = findInsertIndexForViaPoint(clickPx, fromPx, viaPxs, toPx);
    const lngLat = map.unproject(clickPx);
    onInsertViaPoint(edge.id, insertIdx, [lngLat.lng, lngLat.lat]);
  };

  const fitAllNodes = () => {
    const map = mapRef.current;
    if (!map || nodes.length === 0) return;
    if (nodes.length === 1) {
      map.flyTo({ center: [nodes[0].lng, nodes[0].lat], zoom: 9, duration: 700 });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const n of nodes) bounds.extend([n.lng, n.lat]);
    map.fitBounds(bounds, { padding: 110, duration: 700 });
  };

  return (
    <div className="relative flex-1 h-full overflow-hidden bg-[#070707]">
      {/* MapLibre GL Canvas */}
      <div
        ref={containerRef}
        className={`w-full h-full ${
          toolMode === 'add-node' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Synchronized Interactive Vector Overlay */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
        width={viewportSize.width}
        height={viewportSize.height}
      >
        <defs>
          <filter id="canvas-route-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur
              stdDeviation={Math.max(0.8, 3.8 * styleConfig.routeGlowStrength)}
              result="blur"
            />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="canvas-node-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={styleConfig.nodeGlowColor} stopOpacity="1" />
            <stop offset="45%" stopColor={styleConfig.nodeGlowColor} stopOpacity="0.58" />
            <stop offset="100%" stopColor={styleConfig.nodeGlowColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 1. Route Ambient Glow Pass */}
        {styleConfig.routeGlowStrength > 0.02 && (
          <g
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#canvas-route-glow)"
          >
            {builtRoutes.map(({ edge, svgPath }) => (
              <path
                key={`glow-${edge.id}`}
                d={svgPath}
                stroke={styleConfig.routeGlowColor}
                strokeWidth={styleConfig.routeWidth * 2.25}
                opacity={Math.min(0.7, 0.45 * styleConfig.routeGlowStrength)}
              />
            ))}
          </g>
        )}

        {/* 2. Route Core Strokes + Interactive Hit Targets */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {builtRoutes.map(({ edge, from, to, svgPath }) => {
            const isSelected = edge.id === selectedRouteId;
            const isHovered = edge.id === hoveredRouteId;
            return (
              <g key={edge.id}>
                {/* Selection / hover outer accent */}
                {(isSelected || isHovered) && (
                  <path
                    d={svgPath}
                    stroke={isSelected ? '#38bdf8' : styleConfig.routeGlowColor}
                    strokeWidth={styleConfig.routeWidth + 5}
                    opacity={isSelected ? 0.35 : 0.25}
                  />
                )}
                {/* Main crisp route curve */}
                <path
                  d={svgPath}
                  stroke={styleConfig.routeColor}
                  strokeWidth={styleConfig.routeWidth}
                  strokeDasharray={edge.loading ? '6 5' : undefined}
                  opacity={edge.loading ? 0.7 : 1}
                />
                {/* Wide clickable hit-area */}
                <path
                  d={svgPath}
                  stroke="transparent"
                  strokeWidth={16}
                  className="pointer-events-auto cursor-pointer"
                  onMouseEnter={() => setHoveredRouteId(edge.id)}
                  onMouseLeave={() => setHoveredRouteId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectRoute(edge.id);
                    onSelectNode(null);
                  }}
                  onDoubleClick={(e) => handleRouteDoubleClick(e, edge, from, to)}
                />
              </g>
            );
          })}
        </g>

        {/* 3. Rubber-band connect preview line */}
        {toolMode === 'connect' && connectOriginPx && mousePos && (
          <line
            x1={connectOriginPx[0]}
            y1={connectOriginPx[1]}
            x2={mousePos[0]}
            y2={mousePos[1]}
            stroke={styleConfig.routeColor}
            strokeWidth={1.8}
            strokeDasharray="5 5"
            opacity={0.75}
          />
        )}

        {/* 4. Draggable Via-Point Handles for Selected Route */}
        {selectedRouteId &&
          builtRoutes
            .filter((r) => r.edge.id === selectedRouteId)
            .map(({ edge }) =>
              edge.viaPoints.map((vp, idx) => {
                const [vx, vy] = project(vp);
                return (
                  <g
                    key={`via-${edge.id}-${idx}`}
                    transform={`translate(${vx}, ${vy})`}
                    className="pointer-events-auto cursor-move"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (e.altKey || e.button === 2) {
                        onRemoveViaPoint(edge.id, idx);
                        return;
                      }
                      mapRef.current?.dragPan.disable();
                      dragRef.current = {
                        type: 'via',
                        routeId: edge.id,
                        viaIndex: idx,
                        moved: false,
                      };
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRemoveViaPoint(edge.id, idx);
                    }}
                  >
                    <circle r={9} fill="rgba(56, 189, 248, 0.22)" />
                    <circle
                      r={4.5}
                      fill="#0b0b0d"
                      stroke="#38bdf8"
                      strokeWidth={2}
                    />
                  </g>
                );
              })
            )}

        {/* 5. Destination Glowing Nodes */}
        <g>
          {sortedNodes.map((node) => {
            const pos = nodePositions.get(node.id);
            if (!pos) return null;
            const [x, y] = pos;
            const isMajor = node.tier === 'major';
            const r = isMajor ? styleConfig.majorDotRadius : styleConfig.minorDotRadius;
            const haloR = r * (isMajor ? 3.2 : 2.7);
            const isSelected = node.id === selectedNodeId;
            const isConnectOrigin = node.id === connectFromId;
            const isHovered = node.id === hoveredNodeId;

            return (
              <g
                key={node.id}
                transform={`translate(${x}, ${y})`}
                className={`pointer-events-auto ${
                  toolMode === 'connect' ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                }`}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (toolMode === 'connect') {
                    onNodeClickInConnectMode(node.id);
                    return;
                  }
                  onSelectNode(node.id);
                  onSelectRoute(null);
                  mapRef.current?.dragPan.disable();
                  dragRef.current = { type: 'node', nodeId: node.id, moved: false };
                }}
              >
                {/* Invisible generous hit area */}
                <circle r={Math.max(14, haloR)} fill="transparent" />

                {/* Selection / connect ring */}
                {(isSelected || isConnectOrigin || isHovered) && (
                  <circle
                    r={r * 2.25}
                    fill="none"
                    stroke={isConnectOrigin ? '#f59e0b' : '#38bdf8'}
                    strokeWidth={1.6}
                    strokeDasharray={isConnectOrigin ? '3 2' : undefined}
                    opacity={isSelected || isConnectOrigin ? 0.95 : 0.5}
                  />
                )}

                {/* Warm radial glow */}
                <circle
                  r={haloR}
                  fill="url(#canvas-node-glow)"
                  opacity={Math.min(1, 0.45 + 0.55 * styleConfig.routeGlowStrength)}
                />
                {/* Amber outer rim */}
                <circle r={r * 1.12} fill={styleConfig.nodeGlowColor} />
                {/* Bright core */}
                <circle r={r * 0.72} fill={styleConfig.nodeCoreColor} />
              </g>
            );
          })}
        </g>

        {/* 6. Draggable Typography Labels */}
        <g>
          {sortedNodes.map((node) => {
            const pos = nodePositions.get(node.id);
            if (!pos) return null;
            const [x, y] = pos;
            const isMajor = node.tier === 'major';
            const fontSize = isMajor ? styleConfig.majorFontSize : styleConfig.minorFontSize;
            const lx = x + node.labelOffset[0];
            const ly = y + node.labelOffset[1];
            const isSelected = node.id === selectedNodeId;

            return (
              <text
                key={`label-${node.id}`}
                x={lx}
                y={ly}
                fill={styleConfig.labelColor}
                fontSize={fontSize}
                fontFamily={buildFontStack(styleConfig.fontFamily)}
                textAnchor={node.labelAnchor}
                dominantBaseline="central"
                paintOrder="stroke"
                stroke={labelHaloColor}
                strokeWidth={isMajor ? 4 : 3.2}
                strokeLinejoin="round"
                className="pointer-events-auto cursor-move select-none"
                style={{
                  filter: isSelected ? 'drop-shadow(0 0 6px rgba(56,189,248,0.55))' : undefined,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (toolMode === 'connect') {
                    onNodeClickInConnectMode(node.id);
                    return;
                  }
                  onSelectNode(node.id);
                  onSelectRoute(null);
                  mapRef.current?.dragPan.disable();
                  dragRef.current = {
                    type: 'label',
                    nodeId: node.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origOffset: [...node.labelOffset],
                  };
                }}
              >
                {node.name}
              </text>
            );
          })}
        </g>
      </svg>

      {/* Crop Frame Viewfinder Mask (when ratio != free) */}
      {styleConfig.aspectRatio !== 'free' && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          width={viewportSize.width}
          height={viewportSize.height}
        >
          <defs>
            <mask id="crop-cutout">
              <rect width={viewportSize.width} height={viewportSize.height} fill="white" />
              <rect
                x={cropRect.x}
                y={cropRect.y}
                width={cropRect.width}
                height={cropRect.height}
                fill="black"
              />
            </mask>
          </defs>
          <rect
            width={viewportSize.width}
            height={viewportSize.height}
            fill="rgba(0,0,0,0.48)"
            mask="url(#crop-cutout)"
          />
          <rect
            x={cropRect.x}
            y={cropRect.y}
            width={cropRect.width}
            height={cropRect.height}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1}
          />
          {/* Corner viewfinder ticks */}
          <g stroke="rgba(245, 235, 200, 0.7)" strokeWidth={1.5} fill="none">
            <path
              d={`M ${cropRect.x} ${cropRect.y + 14} L ${cropRect.x} ${cropRect.y} L ${cropRect.x + 14} ${cropRect.y}`}
            />
            <path
              d={`M ${cropRect.x + cropRect.width - 14} ${cropRect.y} L ${cropRect.x + cropRect.width} ${cropRect.y} L ${cropRect.x + cropRect.width} ${cropRect.y + 14}`}
            />
            <path
              d={`M ${cropRect.x} ${cropRect.y + cropRect.height - 14} L ${cropRect.x} ${cropRect.y + cropRect.height} L ${cropRect.x + 14} ${cropRect.y + cropRect.height}`}
            />
            <path
              d={`M ${cropRect.x + cropRect.width - 14} ${cropRect.y + cropRect.height} L ${cropRect.x + cropRect.width} ${cropRect.y + cropRect.height} L ${cropRect.x + cropRect.width} ${cropRect.y + cropRect.height - 14}`}
            />
          </g>
          <text
            x={cropRect.x + 8}
            y={cropRect.y - 8}
            fill="rgba(245, 235, 200, 0.65)"
            fontSize={11}
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {styleConfig.aspectRatio} · 导出画幅 ({cropRect.width}×{cropRect.height} @2x/3x)
          </text>
        </svg>
      )}

      {/* Floating Bottom Interaction Toolbar */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-20">
        <div className="flex items-center gap-1 bg-zinc-950/90 backdrop-blur-md border border-zinc-800/90 rounded-full p-1.5 shadow-2xl whitespace-nowrap">
          <button
            onClick={() => setToolMode('select')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition ${
              toolMode === 'select'
                ? 'bg-amber-200/95 text-zinc-950 shadow'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/80'
            }`}
            title="选择、拖动文字或点位 (快捷键 V)"
          >
            <MousePointer2 className="w-3.5 h-3.5 shrink-0" />
            <span>选择 / 拖拽</span>
          </button>

          <button
            onClick={() => setToolMode('add-node')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition ${
              toolMode === 'add-node'
                ? 'bg-amber-200/95 text-zinc-950 shadow'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/80'
            }`}
            title="点击地图添加目的地 (快捷键 P)"
          >
            <MapPinPlus className="w-3.5 h-3.5 shrink-0" />
            <span>地图打点</span>
          </button>

          <button
            onClick={() => setToolMode('connect')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition ${
              toolMode === 'connect'
                ? 'bg-amber-200/95 text-zinc-950 shadow'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/80'
            }`}
            title="依次点击两个目的地连接路线 (快捷键 C)"
          >
            <Spline className="w-3.5 h-3.5 shrink-0" />
            <span>连接路线</span>
          </button>

          <div className="w-px h-4 bg-zinc-800 mx-1 shrink-0" />

          {/* Default route mode selector when connecting */}
          <button
            onClick={() =>
              setDefaultRouteMode(defaultRouteMode === 'road' ? 'free-curve' : 'road')
            }
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs text-zinc-300 hover:text-white hover:bg-zinc-800/80 whitespace-nowrap shrink-0 transition"
            title="切换新建连线的模式：真实公路平滑 vs 自由贝塞尔弧线"
          >
            {defaultRouteMode === 'road' ? (
              <>
                <Route className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>真实公路</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>自由弧线</span>
              </>
            )}
          </button>

          <div className="w-px h-4 bg-zinc-800 mx-0.5 shrink-0" />

          <button
            onClick={fitAllNodes}
            className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/80 shrink-0 transition"
            title="自适应居中全部目的地"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Contextual Subtle Hint */}
        <div className="px-3 py-1 rounded-full bg-zinc-950/75 border border-zinc-800/60 text-[11px] text-zinc-400 backdrop-blur-sm">
          {toolMode === 'add-node' && '点击地图任意位置落点，或在左侧搜索地名快速添加'}
          {toolMode === 'connect' &&
            (connectFromId
              ? '请点击目标站点完成连线（按 Esc 取消）'
              : '依次点击起点与终点即可自动生成有机曲线，支持多分支')}
          {toolMode === 'select' &&
            '直接拖动地名调整方位 · 双击任意路线可插入弯曲控制点（右键控制点删除）'}
        </div>
      </div>

      {/* Subtle unobtrusive map data attribution */}
      <div className="absolute bottom-2 right-3 text-[10px] text-zinc-600 pointer-events-none">
        {styleConfig.basemapProvider === 'mapbox' && styleConfig.mapboxToken
          ? '© Mapbox © OpenStreetMap'
          : '© OpenFreeMap © OpenStreetMap · OSRM'}
      </div>
    </div>
  );
};
