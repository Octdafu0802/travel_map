import React, { useCallback, useEffect, useRef, useState } from 'react';
import type maplibregl from 'maplibre-gl';
import type {
  BasemapProvider,
  LngLat,
  MapHudConfig,
  MapNode,
  ProjectData,
  RouteEdge,
  RouteMode,
  SearchResult,
  StyleConfig,
  ToolMode,
  TransitOption,
  TransitPreference,
} from './types';
import {
  createBlankProject,
  createHongKongSample,
  DEFAULT_HUD,
  DEFAULT_STYLE,
} from './presets/samples';
import { fetchMultiModalRoute, fetchTransitCandidateOptions } from './engine/routing';
import { reverseGeocode } from './engine/geocoding';
import { sortNodesByDay, sortRoutesByDay } from './engine/distance';
import { exportHighResPng, exportLayeredSvg, type CropRect } from './engine/exporter';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { MapCanvas } from './components/MapCanvas';
import { RightPanel } from './components/RightPanel';

const LEGACY_STORAGE_KEY = 'routemap-studio-v2-project';
const SETTINGS_STORAGE_KEY = 'routemap-studio-v2-settings';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadSavedBasemapSettings(): {
  basemapProvider: BasemapProvider;
  mapboxToken: string;
} {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        basemapProvider: parsed?.basemapProvider === 'mapbox' ? 'mapbox' : 'openfreemap',
        mapboxToken: typeof parsed?.mapboxToken === 'string' ? parsed.mapboxToken : '',
      };
    }
    // Migrate Mapbox settings from v2.1 storage if present
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy?.style?.mapboxToken || legacy?.style?.basemapProvider) {
        return {
          basemapProvider: legacy.style.basemapProvider === 'mapbox' ? 'mapbox' : 'openfreemap',
          mapboxToken: typeof legacy.style.mapboxToken === 'string' ? legacy.style.mapboxToken : '',
        };
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return { basemapProvider: 'openfreemap', mapboxToken: '' };
}

/**
 * v2.2: Always open directly into a clean blank canvas on startup
 * instead of loading a tutorial sample, while preserving Mapbox settings.
 */
function loadInitialProject(): ProjectData {
  const blank = createBlankProject();
  const saved = loadSavedBasemapSettings();
  return {
    ...blank,
    style: {
      ...blank.style,
      basemapProvider: saved.basemapProvider,
      mapboxToken: saved.mapboxToken,
    },
  };
}

export default function App() {
  const initialRef = useRef<ProjectData>(loadInitialProject());

  const [title, setTitle] = useState(initialRef.current.title);
  const [nodes, setNodes] = useState<MapNode[]>(initialRef.current.nodes);
  const [routes, setRoutes] = useState<RouteEdge[]>(initialRef.current.routes);
  const [styleConfig, setStyleConfig] = useState<StyleConfig>(initialRef.current.style);
  const [viewport, setViewport] = useState(initialRef.current.viewport);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [defaultRouteMode, setDefaultRouteMode] = useState<RouteMode>('transit');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [customFontLoaded, setCustomFontLoaded] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<Array<{ nodes: MapNode[]; routes: RouteEdge[] }>>([]);

  const mapRef = useRef<maplibregl.Map | null>(null);
  const cropRectRef = useRef<CropRect>({ x: 0, y: 0, width: 800, height: 800 });
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const styleRef = useRef(styleConfig);
  styleRef.current = styleConfig;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-29),
      {
        nodes: structuredClone(nodesRef.current),
        routes: structuredClone(routesRef.current),
      },
    ]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setNodes(last.nodes);
      setRoutes(last.routes);
      return prev.slice(0, -1);
    });
  }, []);

  // Persist basemap provider & Mapbox token settings
  useEffect(() => {
    try {
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          basemapProvider: styleConfig.basemapProvider,
          mapboxToken: styleConfig.mapboxToken,
        })
      );
    } catch {
      // ignore storage error
    }
  }, [styleConfig.basemapProvider, styleConfig.mapboxToken]);

  // Fetch multi-modal geometry for a single route edge
  const hydrateEdgeRoute = useCallback(
    async (
      edgeId: string,
      overrideMode?: RouteMode,
      customWaypoints?: LngLat[],
      overrideTransitPreference?: TransitPreference
    ) => {
      const edge = routesRef.current.find((r) => r.id === edgeId);
      if (!edge) return;
      const from = nodesRef.current.find((n) => n.id === edge.fromId);
      const to = nodesRef.current.find((n) => n.id === edge.toId);
      if (!from || !to) return;

      const mode = overrideMode ?? edge.mode;
      const preference = overrideTransitPreference ?? edge.transitPreference ?? 'all';
      const waypoints: LngLat[] = customWaypoints ?? [
        [from.lng, from.lat],
        ...edge.viaPoints,
        [to.lng, to.lat],
      ];

      setRoutes((prev) =>
        prev.map((r) => (r.id === edgeId ? { ...r, loading: true, error: undefined } : r))
      );

      const res = await fetchMultiModalRoute(
        mode,
        waypoints,
        styleRef.current.mapboxToken,
        preference
      );

      setRoutes((prev) =>
        prev.map((r) =>
          r.id === edgeId
            ? {
                ...r,
                rawCoords: res.coords,
                distanceKm: res.distanceKm,
                transitSummary: res.transitSummary,
                transitOptions: mode === 'transit' ? res.transitOptions : undefined,
                selectedTransitOptionId:
                  mode === 'transit' ? res.selectedTransitOptionId : undefined,
                loading: false,
                error: res.error,
              }
            : r
        )
      );
    },
    []
  );

  // Hydrate all routed edges lacking cached geometry (concurrency = 3)
  const hydrateMissingRoutes = useCallback(
    async (targetRoutes?: RouteEdge[], forceAll = false) => {
      const list = (targetRoutes ?? routesRef.current).filter(
        (r) => r.mode !== 'free-curve' && (forceAll || r.rawCoords.length < 2)
      );
      if (list.length === 0) return;

      const queue = [...list];
      const workers = Array.from({ length: 3 }, async () => {
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item) break;
          await hydrateEdgeRoute(item.id, item.mode, undefined, item.transitPreference);
        }
      });
      await Promise.all(workers);
    },
    [hydrateEdgeRoute]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      hydrateMissingRoutes();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [hydrateMissingRoutes]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isInput) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.key === 'Escape') {
        setConnectFromId(null);
        setToolMode('select');
        return;
      }
      if (isInput) return;

      if (e.key.toLowerCase() === 'v') setToolMode('select');
      else if (e.key.toLowerCase() === 'p') setToolMode('add-node');
      else if (e.key.toLowerCase() === 'c') setToolMode('connect');
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedRouteId) {
          pushUndo();
          setRoutes((prev) => prev.filter((r) => r.id !== selectedRouteId));
          setSelectedRouteId(null);
        } else if (selectedNodeId) {
          pushUndo();
          setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
          setRoutes((prev) =>
            prev.filter((r) => r.fromId !== selectedNodeId && r.toId !== selectedNodeId)
          );
          setSelectedNodeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, pushUndo, selectedNodeId, selectedRouteId]);

  // Map click add node + automatic reverse geocoding for accurate place naming
  const handleMapClickAddNode = useCallback(
    (lng: number, lat: number) => {
      pushUndo();
      const id = uid('n');
      const fallbackName = `站点 ${nodesRef.current.length + 1}`;
      const newNode: MapNode = {
        id,
        name: fallbackName,
        lng,
        lat,
        tier: 'minor',
        labelOffset: [12, 2],
        labelAnchor: 'start',
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(id);
      setSelectedRouteId(null);

      // Auto reverse geocode in background
      reverseGeocode(lng, lat).then((detected) => {
        if (!detected) return;
        setNodes((prev) =>
          prev.map((n) => (n.id === id && n.name === fallbackName ? { ...n, name: detected } : n))
        );
      });
    },
    [pushUndo]
  );

  const handleAddNodeFromSearch = useCallback(
    (result: SearchResult, tier: 'major' | 'minor') => {
      pushUndo();
      const newNode: MapNode = {
        id: uid('n'),
        name: result.name,
        lng: result.lng,
        lat: result.lat,
        tier,
        labelOffset: [tier === 'major' ? 13 : 11, 2],
        labelAnchor: 'start',
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(newNode.id);
      setSelectedRouteId(null);
      mapRef.current?.flyTo({
        center: [result.lng, result.lat],
        zoom: Math.max(mapRef.current.getZoom(), 11.5),
        duration: 650,
      });
      showToast(`已标记${tier === 'major' ? '主要' : '次要'}目的地「${result.name}」`);
    },
    [pushUndo, showToast]
  );

  const handleUpdateNode = useCallback((id: string, patch: Partial<MapNode>) => {
    setNodes((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, ...patch } : n));
      return 'day' in patch ? sortNodesByDay(next) : next;
    });
  }, []);

  const handleDeleteNode = useCallback(
    (id: string) => {
      pushUndo();
      setNodes((prev) => prev.filter((n) => n.id !== id));
      setRoutes((prev) => prev.filter((r) => r.fromId !== id && r.toId !== id));
      if (selectedNodeId === id) setSelectedNodeId(null);
      if (connectFromId === id) setConnectFromId(null);
    },
    [pushUndo, selectedNodeId, connectFromId]
  );

  const handleUpdateNodePos = useCallback(
    (nodeId: string, lng: number, lat: number, commit: boolean) => {
      setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, lng, lat } : n)));
      if (commit) {
        const affected = routesRef.current.filter(
          (r) => r.mode !== 'free-curve' && (r.fromId === nodeId || r.toId === nodeId)
        );
        affected.forEach((r) => {
          const from =
            r.fromId === nodeId
              ? { lng, lat }
              : nodesRef.current.find((n) => n.id === r.fromId);
          const to =
            r.toId === nodeId
              ? { lng, lat }
              : nodesRef.current.find((n) => n.id === r.toId);
          if (from && to) {
            hydrateEdgeRoute(
              r.id,
              r.mode,
              [[from.lng, from.lat], ...r.viaPoints, [to.lng, to.lat]],
              r.transitPreference
            );
          }
        });
      }
    },
    [hydrateEdgeRoute]
  );

  const handleUpdateNodeLabelOffset = useCallback(
    (nodeId: string, offset: [number, number], anchor: 'start' | 'middle' | 'end') => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId ? { ...n, labelOffset: offset, labelAnchor: anchor } : n
        )
      );
    },
    []
  );

  // Route creation & editing
  const createConnection = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const duplicate = routesRef.current.some(
        (r) =>
          (r.fromId === fromId && r.toId === toId) ||
          (r.fromId === toId && r.toId === fromId)
      );
      if (duplicate) {
        showToast('这两站之间已经存在连线');
        return;
      }
      pushUndo();
      const id = uid('r');
      const fromNode = nodesRef.current.find((n) => n.id === fromId);
      const toNode = nodesRef.current.find((n) => n.id === toId);
      const inheritedDay = toNode?.day ?? fromNode?.day;

      const newEdge: RouteEdge = {
        id,
        fromId,
        toId,
        mode: defaultRouteMode,
        day: inheritedDay,
        viaPoints: [],
        rawCoords: [],
        transitPreference: defaultRouteMode === 'transit' ? 'all' : undefined,
        curveArch: defaultRouteMode === 'free-curve' ? 0.18 : undefined,
        loading: defaultRouteMode !== 'free-curve',
      };
      setRoutes((prev) => sortRoutesByDay([...prev, newEdge], false));
      setSelectedRouteId(id);
      setSelectedNodeId(null);

      if (defaultRouteMode !== 'free-curve' && fromNode && toNode) {
        window.setTimeout(() => {
          hydrateEdgeRoute(
            id,
            defaultRouteMode,
            [
              [fromNode.lng, fromNode.lat],
              [toNode.lng, toNode.lat],
            ],
            'all'
          );
        }, 0);
      }
    },
    [defaultRouteMode, hydrateEdgeRoute, pushUndo, showToast]
  );

  const handleNodeClickInConnectMode = useCallback(
    (nodeId: string) => {
      if (!connectFromId) {
        setConnectFromId(nodeId);
        setSelectedNodeId(nodeId);
      } else if (connectFromId === nodeId) {
        setConnectFromId(null);
      } else {
        createConnection(connectFromId, nodeId);
        setConnectFromId(nodeId);
      }
    },
    [connectFromId, createConnection]
  );

  const handleUpdateRoute = useCallback(
    (id: string, patch: Partial<RouteEdge>, refetch = false) => {
      const dayChanged = 'day' in patch;
      if (dayChanged) pushUndo();
      setRoutes((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, ...patch } : r));
        return dayChanged ? sortRoutesByDay(next, false) : next;
      });
      if (refetch) {
        window.setTimeout(
          () => hydrateEdgeRoute(id, patch.mode, undefined, patch.transitPreference),
          0
        );
      }
    },
    [hydrateEdgeRoute, pushUndo]
  );

  // Fetch / filter public transit candidates for manual selection
  const handleFetchTransitOptions = useCallback(
    async (edgeId: string, preference: TransitPreference, autoSelectFirst: boolean) => {
      const edge = routesRef.current.find((r) => r.id === edgeId);
      if (!edge) return;
      const from = nodesRef.current.find((n) => n.id === edge.fromId);
      const to = nodesRef.current.find((n) => n.id === edge.toId);
      if (!from || !to) return;

      if (autoSelectFirst) {
        pushUndo();
        setRoutes((prev) =>
          prev.map((r) =>
            r.id === edgeId ? { ...r, transitPreference: preference } : r
          )
        );
        await hydrateEdgeRoute(edgeId, 'transit', undefined, preference);
        return;
      }

      // Browse candidates without overwriting current geometry yet
      setRoutes((prev) =>
        prev.map((r) =>
          r.id === edgeId
            ? { ...r, transitPreference: preference, loading: true, error: undefined }
            : r
        )
      );

      const options = await fetchTransitCandidateOptions(
        [
          [from.lng, from.lat],
          ...edge.viaPoints,
          [to.lng, to.lat],
        ],
        preference
      );

      setRoutes((prev) =>
        prev.map((r) => {
          if (r.id !== edgeId) return r;
          const matched = options.find((o) => o.summary === r.transitSummary);
          return {
            ...r,
            loading: false,
            transitOptions: options,
            selectedTransitOptionId: matched?.id ?? r.selectedTransitOptionId,
          };
        })
      );
    },
    [hydrateEdgeRoute, pushUndo]
  );

  const handleSelectTransitOption = useCallback(
    (edgeId: string, option: TransitOption) => {
      pushUndo();
      setRoutes((prev) =>
        prev.map((r) =>
          r.id === edgeId
            ? {
                ...r,
                rawCoords: option.coords,
                distanceKm: option.distanceKm,
                transitSummary: option.summary,
                selectedTransitOptionId: option.id,
                error: undefined,
              }
            : r
        )
      );
      showToast(`已切换公共交通方案：${option.summary}`);
    },
    [pushUndo, showToast]
  );

  // Manual route reordering (drag-and-drop or up/down arrows)
  const handleMoveRoute = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      const len = routesRef.current.length;
      if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len) return;
      pushUndo();
      setRoutes((prev) => {
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return next;
      });
    },
    [pushUndo]
  );

  const handleSortRoutesByDay = useCallback(() => {
    if (routesRef.current.length <= 1) return;
    pushUndo();
    setRoutes((prev) => sortRoutesByDay(prev, true));
    showToast('已按天数与行程连接顺序自动排序路线');
  }, [pushUndo, showToast]);

  const handleSortNodesByDay = useCallback(() => {
    if (nodesRef.current.length <= 1) return;
    pushUndo();
    setNodes((prev) => sortNodesByDay(prev));
    showToast('已按天数顺序自动排序目的地');
  }, [pushUndo, showToast]);

  const handleDeleteRoute = useCallback(
    (id: string) => {
      pushUndo();
      setRoutes((prev) => prev.filter((r) => r.id !== id));
      if (selectedRouteId === id) setSelectedRouteId(null);
    },
    [pushUndo, selectedRouteId]
  );

  const handleInsertViaPoint = useCallback(
    (routeId: string, insertIndex: number, lngLat: LngLat) => {
      const existing = routesRef.current.find((r) => r.id === routeId);
      if (!existing) return;
      pushUndo();
      const nextVia = [...existing.viaPoints];
      nextVia.splice(insertIndex, 0, lngLat);

      setRoutes((prev) =>
        prev.map((r) => (r.id === routeId ? { ...r, viaPoints: nextVia } : r))
      );
      setSelectedRouteId(routeId);
      setSelectedNodeId(null);

      if (existing.mode !== 'free-curve') {
        const from = nodesRef.current.find((n) => n.id === existing.fromId);
        const to = nodesRef.current.find((n) => n.id === existing.toId);
        if (from && to) {
          window.setTimeout(() => {
            hydrateEdgeRoute(
              routeId,
              existing.mode,
              [[from.lng, from.lat], ...nextVia, [to.lng, to.lat]],
              existing.transitPreference
            );
          }, 0);
        }
      }
      showToast('已插入控制点，可拖动塑形（右键删除）');
    },
    [hydrateEdgeRoute, pushUndo, showToast]
  );

  const handleMoveViaPoint = useCallback(
    (routeId: string, viaIndex: number, lngLat: LngLat, commit: boolean) => {
      let updatedVia: LngLat[] = [];
      let targetEdge: RouteEdge | undefined;

      setRoutes((prev) =>
        prev.map((r) => {
          if (r.id !== routeId) return r;
          const nextVia = r.viaPoints.map((vp, idx) => (idx === viaIndex ? lngLat : vp));
          updatedVia = nextVia;
          targetEdge = { ...r, viaPoints: nextVia };
          return targetEdge;
        })
      );

      if (commit && targetEdge && targetEdge.mode !== 'free-curve') {
        const from = nodesRef.current.find((n) => n.id === targetEdge!.fromId);
        const to = nodesRef.current.find((n) => n.id === targetEdge!.toId);
        if (from && to) {
          hydrateEdgeRoute(
            routeId,
            targetEdge.mode,
            [[from.lng, from.lat], ...updatedVia, [to.lng, to.lat]],
            targetEdge.transitPreference
          );
        }
      }
    },
    [hydrateEdgeRoute]
  );

  const handleRemoveViaPoint = useCallback(
    (routeId: string, viaIndex: number) => {
      const existing = routesRef.current.find((r) => r.id === routeId);
      if (!existing) return;
      pushUndo();
      const nextVia = existing.viaPoints.filter((_, idx) => idx !== viaIndex);

      setRoutes((prev) =>
        prev.map((r) => (r.id === routeId ? { ...r, viaPoints: nextVia } : r))
      );

      if (existing.mode !== 'free-curve') {
        const from = nodesRef.current.find((n) => n.id === existing.fromId);
        const to = nodesRef.current.find((n) => n.id === existing.toId);
        if (from && to) {
          window.setTimeout(() => {
            hydrateEdgeRoute(
              routeId,
              existing.mode,
              [[from.lng, from.lat], ...nextVia, [to.lng, to.lat]],
              existing.transitPreference
            );
          }, 0);
        }
      }
    },
    [hydrateEdgeRoute, pushUndo]
  );

  const applySampleProject = useCallback(
    (sample: ProjectData, toastMsg: string) => {
      pushUndo();
      setTitle(sample.title);
      setNodes(sample.nodes);
      setRoutes(sample.routes);
      setStyleConfig((prev) => ({
        ...sample.style,
        mapboxToken: prev.mapboxToken,
        basemapProvider: prev.basemapProvider,
      }));
      setSelectedNodeId(null);
      setSelectedRouteId(null);
      setConnectFromId(null);
      mapRef.current?.flyTo({
        center: sample.viewport.center,
        zoom: sample.viewport.zoom,
        duration: 750,
      });
      window.setTimeout(() => hydrateMissingRoutes(sample.routes, true), 150);
      showToast(toastMsg);
    },
    [hydrateMissingRoutes, pushUndo, showToast]
  );

  const handleClearAll = useCallback(() => {
    pushUndo();
    const blank = createBlankProject();
    setTitle(blank.title);
    setNodes([]);
    setRoutes([]);
    setStyleConfig((prev) => ({
      ...prev,
      hud: {
        ...prev.hud,
        subtitle: '',
        dateRange: '',
        daysOverride: undefined,
      },
    }));
    setSelectedNodeId(null);
    setSelectedRouteId(null);
    setConnectFromId(null);
    showToast('已新建空白画布，可用顶部搜索框精准查找地点');
  }, [pushUndo, showToast]);

  const handleSaveJson = useCallback(() => {
    const data: ProjectData = {
      version: 2,
      title,
      viewport,
      nodes,
      routes: routes.map(
        ({ loading, error, transitOptions, selectedTransitOptionId, ...rest }) => rest
      ),
      style: { ...styleConfig, mapboxToken: '' },
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title || 'travel-route'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('工程文件已保存 (.json)');
  }, [nodes, routes, showToast, styleConfig, title, viewport]);

  const handleLoadJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as ProjectData;
        if (!parsed || !Array.isArray(parsed.nodes)) {
          showToast('无效的工程文件');
          return;
        }
        pushUndo();
        setTitle(parsed.title || file.name.replace(/\.json$/i, ''));
        setNodes(parsed.nodes);
        setRoutes(parsed.routes || []);
        setStyleConfig((prev) => ({
          ...DEFAULT_STYLE,
          ...parsed.style,
          hud: { ...DEFAULT_HUD, ...(parsed.style?.hud ?? {}) },
          mapboxToken: prev.mapboxToken,
          basemapProvider: prev.basemapProvider,
        }));
        if (parsed.viewport) {
          mapRef.current?.flyTo({
            center: parsed.viewport.center,
            zoom: parsed.viewport.zoom,
            duration: 600,
          });
        }
        window.setTimeout(() => hydrateMissingRoutes(parsed.routes || []), 150);
        showToast(`已打开工程「${parsed.title || file.name}」`);
      } catch {
        showToast('读取工程文件失败');
      }
    },
    [hydrateMissingRoutes, pushUndo, showToast]
  );

  const handleUploadFont = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        const fontName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
        const face = new FontFace(fontName, buf);
        await face.load();
        document.fonts.add(face);
        setCustomFontLoaded(fontName);
        setStyleConfig((prev) => ({ ...prev, fontFamily: fontName }));
        showToast(`已加载字体「${fontName}」`);
      } catch {
        showToast('字体文件加载失败，请确认格式为 .ttf/.otf/.woff2');
      }
    },
    [showToast]
  );

  const handleExportPng = useCallback(
    async (scale: number) => {
      const map = mapRef.current;
      if (!map) return;
      try {
        await exportHighResPng({
          map,
          title,
          nodes: nodesRef.current,
          routes: routesRef.current,
          style: styleRef.current,
          crop: cropRectRef.current,
          scale,
          filename: `${title || 'route-map'}_${scale}x.png`,
        });
        showToast(`已导出 ${scale}x 超清 PNG 成品图`);
      } catch (err) {
        console.error(err);
        showToast('PNG 导出失败，请检查控制台日志');
      }
    },
    [showToast, title]
  );

  const handleExportSvg = useCallback(
    async (includeBasemap: boolean) => {
      const map = mapRef.current;
      if (!map) return;
      try {
        await exportLayeredSvg({
          map,
          title,
          nodes: nodesRef.current,
          routes: routesRef.current,
          style: styleRef.current,
          crop: cropRectRef.current,
          includeBasemap,
          filename: `${title || 'route-map'}_layered.svg`,
        });
        showToast('已导出分层 SVG，可直接拖入 Figma / Illustrator');
      } catch (err) {
        console.error(err);
        showToast('SVG 导出失败，请检查控制台日志');
      }
    },
    [showToast, title]
  );

  const handleChangeHud = useCallback((patch: Partial<MapHudConfig>) => {
    setStyleConfig((prev) => ({
      ...prev,
      hud: { ...prev.hud, ...patch },
    }));
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0b0d] text-zinc-100 font-ui overflow-hidden">
      <TopBar
        title={title}
        onChangeTitle={setTitle}
        canUndo={undoStack.length > 0}
        onUndo={handleUndo}
        onLoadSample={() =>
          applySampleProject(
            createHongKongSample(),
            '已载入香港三日示例，正在规划港铁 / 巴士 / 步行路线…'
          )
        }
        onClearAll={handleClearAll}
        onSaveJson={handleSaveJson}
        onLoadJson={handleLoadJson}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar
          nodes={nodes}
          routes={routes}
          selectedNodeId={selectedNodeId}
          selectedRouteId={selectedRouteId}
          globalSmoothness={styleConfig.smoothness}
          daysOverride={styleConfig.hud.daysOverride}
          colorByDay={styleConfig.hud.colorByDay}
          onSelectNode={setSelectedNodeId}
          onSelectRoute={setSelectedRouteId}
          onUpdateNode={handleUpdateNode}
          onDeleteNode={handleDeleteNode}
          onFlyToNode={(node) =>
            mapRef.current?.flyTo({
              center: [node.lng, node.lat],
              zoom: Math.max(mapRef.current.getZoom(), 11.5),
              duration: 550,
            })
          }
          onStartConnectFrom={(nodeId) => {
            setToolMode('connect');
            setConnectFromId(nodeId);
            showToast('请点击另一个站点以完成连线');
          }}
          onUpdateRoute={handleUpdateRoute}
          onDeleteRoute={handleDeleteRoute}
          onMoveRoute={handleMoveRoute}
          onSortRoutesByDay={handleSortRoutesByDay}
          onSortNodesByDay={handleSortNodesByDay}
          onFetchTransitOptions={handleFetchTransitOptions}
          onSelectTransitOption={handleSelectTransitOption}
          onRefetchAllRoutes={() => hydrateMissingRoutes(undefined, true)}
        />

        <MapCanvas
          title={title}
          nodes={nodes}
          routes={routes}
          styleConfig={styleConfig}
          initialViewport={initialRef.current.viewport}
          currentCenter={viewport.center}
          toolMode={toolMode}
          setToolMode={(m) => {
            setToolMode(m);
            if (m !== 'connect') setConnectFromId(null);
          }}
          defaultRouteMode={defaultRouteMode}
          setDefaultRouteMode={setDefaultRouteMode}
          selectedNodeId={selectedNodeId}
          selectedRouteId={selectedRouteId}
          connectFromId={connectFromId}
          onSelectNode={setSelectedNodeId}
          onSelectRoute={setSelectedRouteId}
          onMapClickAddNode={handleMapClickAddNode}
          onAddNodeFromSearch={handleAddNodeFromSearch}
          onToggleReferenceLabels={() =>
            setStyleConfig((prev) => ({
              ...prev,
              showReferenceLabels: !prev.showReferenceLabels,
            }))
          }
          onNodeClickInConnectMode={handleNodeClickInConnectMode}
          onUpdateNodePos={handleUpdateNodePos}
          onUpdateNodeLabelOffset={handleUpdateNodeLabelOffset}
          onInsertViaPoint={handleInsertViaPoint}
          onMoveViaPoint={handleMoveViaPoint}
          onRemoveViaPoint={handleRemoveViaPoint}
          onViewportChange={(center, zoom) => setViewport({ center, zoom })}
          onMapReady={(m) => {
            mapRef.current = m;
          }}
          onCropRectChange={(rect) => {
            cropRectRef.current = rect;
          }}
        />

        <RightPanel
          styleConfig={styleConfig}
          onChangeStyle={(patch) => setStyleConfig((prev) => ({ ...prev, ...patch }))}
          onChangeHud={handleChangeHud}
          onExportPng={handleExportPng}
          onExportSvg={handleExportSvg}
          customFontLoaded={customFontLoaded}
          onUploadFont={handleUploadFont}
        />
      </div>

      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900/95 border border-amber-300/40 text-xs text-amber-100 shadow-2xl backdrop-blur-md pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
