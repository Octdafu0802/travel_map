import React, { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type {
  CustomThemePreset,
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
} from './presets/samples';
import {
  clearRouteCache,
  fetchMultiModalRoute,
  fetchTransitCandidateOptions,
} from './engine/routing';
import { reverseGeocode, searchPlaces } from './engine/geocoding';
import { sortNodesByDay, sortRoutesByDay } from './engine/distance';
import { computeAutoLabelOffsets } from './engine/smoothing';
import {
  exportHighResPng,
  exportLayeredSvg,
  sanitizeFilename,
  type CropRect,
} from './engine/exporter';
import {
  inferNodeIcon,
  mergeProjectData,
  parseBatchPlaceText,
  parseExternalTrackFile,
  parseProjectJsonText,
  serializeProjectCompact,
} from './engine/importer';
import {
  clearRecoveryDraft,
  loadCustomThemes,
  loadPersistedCustomFonts,
  loadRecoveryDraft,
  loadSavedBasemapSettings,
  persistCustomFont,
  removePersistedCustomFont,
  saveBasemapSettings,
  saveCustomThemes,
  saveRecoveryDraft,
  type SavedDraftInfo,
} from './engine/storage';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { MapCanvas } from './components/MapCanvas';
import { RightPanel } from './components/RightPanel';
import { ImportModal } from './components/ImportModal';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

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

interface HistorySnapshot {
  nodes: MapNode[];
  routes: RouteEdge[];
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
  const [focusedDay, setFocusedDay] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const [customThemes, setCustomThemes] = useState<CustomThemePreset[]>(() => loadCustomThemes());
  const [customFonts, setCustomFonts] = useState<string[]>([]);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<SavedDraftInfo | null>(() =>
    loadRecoveryDraft()
  );
  const [isDirty, setIsDirty] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect>({ x: 0, y: 0, width: 800, height: 800 });
  const [toast, setToast] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  const mapRef = useRef<maplibregl.Map | null>(null);
  const cropRectRef = useRef<CropRect>(cropRect);
  cropRectRef.current = cropRect;
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const styleRef = useRef(styleConfig);
  styleRef.current = styleConfig;
  const undoStackRef = useRef(undoStack);
  undoStackRef.current = undoStack;
  const redoStackRef = useRef(redoStack);
  redoStackRef.current = redoStack;

  // Per-edge monotonic request counter to prevent stale out-of-order API overwrites
  const routeReqSeqRef = useRef<Map<string, number>>(new Map());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  // Load persisted custom fonts from IndexedDB on startup
  useEffect(() => {
    loadPersistedCustomFonts().then((names) => {
      if (names.length > 0) setCustomFonts(names);
    });
  }, []);

  const pushUndo = useCallback(() => {
    const snap: HistorySnapshot = {
      nodes: structuredClone(nodesRef.current),
      routes: structuredClone(routesRef.current),
    };
    setUndoStack((prev) => [...prev.slice(-24), snap]);
    setRedoStack([]);
    setIsDirty(true);
  }, []);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prevSnap = stack[stack.length - 1];
    const currentSnap: HistorySnapshot = {
      nodes: structuredClone(nodesRef.current),
      routes: structuredClone(routesRef.current),
    };
    setUndoStack(stack.slice(0, -1));
    setRedoStack((r) => [...r.slice(-24), currentSnap]);
    setNodes(prevSnap.nodes);
    setRoutes(prevSnap.routes);
    setIsDirty(true);
  }, []);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const nextSnap = stack[stack.length - 1];
    const currentSnap: HistorySnapshot = {
      nodes: structuredClone(nodesRef.current),
      routes: structuredClone(routesRef.current),
    };
    setRedoStack(stack.slice(0, -1));
    setUndoStack((u) => [...u.slice(-24), currentSnap]);
    setNodes(nextSnap.nodes);
    setRoutes(nextSnap.routes);
    setIsDirty(true);
  }, []);

  // Persist basemap provider & Mapbox token settings
  useEffect(() => {
    saveBasemapSettings(styleConfig.basemapProvider, styleConfig.mapboxToken);
  }, [styleConfig.basemapProvider, styleConfig.mapboxToken]);

  // Debounced auto-save recovery draft whenever canvas has content
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      saveRecoveryDraft({
        version: 2,
        title,
        viewport,
        nodes,
        routes,
        style: styleConfig,
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isDirty, title, viewport, nodes, routes, styleConfig]);

  // Flush draft synchronously & warn before accidental refresh / close when dirty
  const titleRef = useRef(title);
  titleRef.current = title;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty || (nodesRef.current.length === 0 && routesRef.current.length === 0)) return;
      saveRecoveryDraft({
        version: 2,
        title: titleRef.current,
        viewport: viewportRef.current,
        nodes: nodesRef.current,
        routes: routesRef.current,
        style: styleRef.current,
      });
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // Crop-aware fitBounds helper (used for single-day focus, import, batch add)
  const fitNodesInsideCrop = useCallback((targetNodes: MapNode[]) => {
    const map = mapRef.current;
    if (!map || targetNodes.length === 0) return;
    if (targetNodes.length === 1) {
      map.flyTo({
        center: [targetNodes[0].lng, targetNodes[0].lat],
        zoom: Math.max(map.getZoom(), 11),
        duration: 650,
      });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const n of targetNodes) bounds.extend([n.lng, n.lat]);
    const container = map.getContainer();
    const vw = container.clientWidth || 800;
    const vh = container.clientHeight || 800;
    const rect = cropRectRef.current;
    const innerPad = Math.min(72, Math.round(Math.min(rect.width, rect.height) * 0.14));
    map.fitBounds(bounds, {
      padding: {
        top: Math.max(40, rect.y + innerPad),
        left: Math.max(40, rect.x + innerPad),
        right: Math.max(40, vw - (rect.x + rect.width) + innerPad),
        bottom: Math.max(60, vh - (rect.y + rect.height) + innerPad),
      },
      duration: 680,
    });
  }, []);

  // Fetch multi-modal geometry for a single route edge with stale-response protection
  const hydrateEdgeRoute = useCallback(
    async (
      edgeId: string,
      overrideMode?: RouteMode,
      customWaypoints?: LngLat[],
      overrideTransitPreference?: TransitPreference,
      bypassCache = false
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

      const reqSeq = (routeReqSeqRef.current.get(edgeId) ?? 0) + 1;
      routeReqSeqRef.current.set(edgeId, reqSeq);

      setRoutes((prev) =>
        prev.map((r) => (r.id === edgeId ? { ...r, loading: true, error: undefined } : r))
      );

      const res = await fetchMultiModalRoute(
        mode,
        waypoints,
        styleRef.current.mapboxToken,
        preference,
        bypassCache
      );

      // Discard stale response if a newer request was issued for this edge
      if (routeReqSeqRef.current.get(edgeId) !== reqSeq) return;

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
      if (forceAll) clearRouteCache();
      const list = (targetRoutes ?? routesRef.current).filter(
        (r) =>
          r.mode !== 'free-curve' &&
          r.mode !== 'flight' &&
          (forceAll || r.rawCoords.length < 2)
      );
      if (list.length === 0) return;

      const queue = [...list];
      const workers = Array.from({ length: 3 }, async () => {
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item) break;
          await hydrateEdgeRoute(item.id, item.mode, undefined, item.transitPreference, forceAll);
        }
      });
      await Promise.all(workers);
    },
    [hydrateEdgeRoute]
  );

  // Keyboard shortcuts + Electron native Edit menu bridge + arrow key label nudging
  useEffect(() => {
    const onAppUndo = () => handleUndo();
    const onAppRedo = () => handleRedo();
    window.addEventListener('app-undo', onAppUndo);
    window.addEventListener('app-redo', onAppRedo);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !isInput) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Escape') {
        if (importModalOpen) {
          setImportModalOpen(false);
          return;
        }
        setConnectFromId(null);
        setToolMode('select');
        return;
      }
      if (isInput || importModalOpen) return;

      // Arrow keys nudge selected node label by 1px (Shift+Arrow by 5px)
      if (
        selectedNodeId &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        setNodes((prev) =>
          prev.map((n) => {
            if (n.id !== selectedNodeId) return n;
            const nx = Math.round(n.labelOffset[0] + dx);
            const ny = Math.round(n.labelOffset[1] + dy);
            const anchor: 'start' | 'middle' | 'end' =
              nx > 6 ? 'start' : nx < -6 ? 'end' : 'middle';
            return { ...n, labelOffset: [nx, ny], labelAnchor: anchor };
          })
        );
        setIsDirty(true);
        return;
      }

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
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('app-undo', onAppUndo);
      window.removeEventListener('app-redo', onAppRedo);
    };
  }, [handleUndo, handleRedo, pushUndo, selectedNodeId, selectedRouteId, importModalOpen]);

  // Map click add node + automatic reverse geocoding
  const handleMapClickAddNode = useCallback(
    (lng: number, lat: number) => {
      pushUndo();
      setPendingDraft(null);
      const id = uid('n');
      const fallbackName = `站点 ${nodesRef.current.length + 1}`;
      const newNode: MapNode = {
        id,
        name: fallbackName,
        lng,
        lat,
        tier: 'minor',
        day: focusedDay ?? undefined,
        labelOffset: [12, 2],
        labelAnchor: 'start',
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(id);
      setSelectedRouteId(null);

      reverseGeocode(lng, lat).then((detected) => {
        if (!detected) return;
        const inferredIcon = inferNodeIcon(detected);
        setNodes((prev) =>
          prev.map((n) =>
            n.id === id && n.name === fallbackName
              ? { ...n, name: detected, icon: inferredIcon !== 'dot' ? inferredIcon : n.icon }
              : n
          )
        );
      });
    },
    [pushUndo, focusedDay]
  );

  const handleAddNodeFromSearch = useCallback(
    (result: SearchResult, tier: 'major' | 'minor') => {
      pushUndo();
      setPendingDraft(null);
      const inferredIcon = inferNodeIcon(result.name, result.category);
      const newNode: MapNode = {
        id: uid('n'),
        name: result.name,
        lng: result.lng,
        lat: result.lat,
        tier,
        icon: inferredIcon !== 'dot' ? inferredIcon : undefined,
        day: focusedDay ?? undefined,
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
    [pushUndo, showToast, focusedDay]
  );

  const handleUpdateNode = useCallback(
    (id: string, patch: Partial<MapNode>, recordUndo = false) => {
      if (recordUndo) pushUndo();
      else setIsDirty(true);
      setNodes((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, ...patch } : n));
        return 'day' in patch ? sortNodesByDay(next) : next;
      });
    },
    [pushUndo]
  );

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

  const rehydrateAffectedEdges = useCallback(
    (nodeId: string, lng: number, lat: number) => {
      const affected = routesRef.current.filter(
        (r) =>
          r.mode !== 'free-curve' &&
          r.mode !== 'flight' &&
          (r.fromId === nodeId || r.toId === nodeId)
      );
      affected.forEach((r) => {
        const from =
          r.fromId === nodeId ? { lng, lat } : nodesRef.current.find((n) => n.id === r.fromId);
        const to =
          r.toId === nodeId ? { lng, lat } : nodesRef.current.find((n) => n.id === r.toId);
        if (from && to) {
          hydrateEdgeRoute(
            r.id,
            r.mode,
            [[from.lng, from.lat], ...r.viaPoints, [to.lng, to.lat]],
            r.transitPreference
          );
        }
      });
    },
    [hydrateEdgeRoute]
  );

  const handleUpdateNodePos = useCallback(
    (nodeId: string, lng: number, lat: number, commit: boolean) => {
      setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, lng, lat } : n)));
      if (commit) {
        rehydrateAffectedEdges(nodeId, lng, lat);
      }
    },
    [rehydrateAffectedEdges]
  );

  const handleCommitNodeCoords = useCallback(
    (nodeId: string, lng: number, lat: number) => {
      rehydrateAffectedEdges(nodeId, lng, lat);
    },
    [rehydrateAffectedEdges]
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

  // One-click smart label auto-avoidance
  const handleAutoLayoutLabels = useCallback(() => {
    const map = mapRef.current;
    if (!map || nodesRef.current.length === 0) return;
    pushUndo();
    const project = (coord: LngLat): [number, number] => {
      const p = map.project(coord);
      return [p.x, p.y];
    };
    const nextMap = computeAutoLabelOffsets(nodesRef.current, routesRef.current, project);
    setNodes((prev) =>
      prev.map((n) => {
        const computed = nextMap.get(n.id);
        return computed ? { ...n, ...computed } : n;
      })
    );
    showToast('已根据路线走向与周边站点自动避让全部标签');
  }, [pushUndo, showToast]);

  // Route creation — now supports round-trip (A->B and B->A) and multi-mode legs between the same pair!
  const createConnection = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const fromNode = nodesRef.current.find((n) => n.id === fromId);
      const toNode = nodesRef.current.find((n) => n.id === toId);
      const inheritedDay = focusedDay ?? toNode?.day ?? fromNode?.day;

      // Only block exact same-direction + same-mode + same-day accidental double-click
      const exactDup = routesRef.current.some(
        (r) =>
          r.fromId === fromId &&
          r.toId === toId &&
          r.mode === defaultRouteMode &&
          r.day === inheritedDay
      );
      if (exactDup) {
        showToast('同方向、同交通与同天的连线已存在（可切换交通/天数或连反方向往返）');
        return;
      }

      const isReturn = routesRef.current.some(
        (r) =>
          (r.fromId === toId && r.toId === fromId) || (r.fromId === fromId && r.toId === toId)
      );

      pushUndo();
      setPendingDraft(null);
      const id = uid('r');
      const isArc = defaultRouteMode === 'free-curve' || defaultRouteMode === 'flight';

      const newEdge: RouteEdge = {
        id,
        fromId,
        toId,
        mode: defaultRouteMode,
        day: inheritedDay,
        viaPoints: [],
        rawCoords: [],
        transitPreference: defaultRouteMode === 'transit' ? 'all' : undefined,
        curveArch:
          defaultRouteMode === 'flight'
            ? 0.24
            : defaultRouteMode === 'free-curve'
              ? 0.18
              : undefined,
        loading: !isArc,
      };
      setRoutes((prev) => sortRoutesByDay([...prev, newEdge], false));
      setSelectedRouteId(id);
      setSelectedNodeId(null);

      if (isReturn) {
        showToast('已添加往返/双线，画布会自动轻微错开避免重叠');
      }

      if (!isArc && fromNode && toNode) {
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
    [defaultRouteMode, focusedDay, hydrateEdgeRoute, pushUndo, showToast]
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
      const shouldRecordUndo =
        'day' in patch || 'mode' in patch || 'viaPoints' in patch;
      if (shouldRecordUndo) pushUndo();
      else setIsDirty(true);

      setRoutes((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, ...patch } : r));
        return 'day' in patch ? sortRoutesByDay(next, false) : next;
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

  const handleReverseRoute = useCallback(
    (id: string) => {
      const edge = routesRef.current.find((r) => r.id === id);
      if (!edge) return;
      pushUndo();
      const reversedVia = [...edge.viaPoints].reverse();
      const reversedCoords = [...edge.rawCoords].reverse();
      const flippedArch = typeof edge.curveArch === 'number' ? -edge.curveArch : undefined;

      setRoutes((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                fromId: r.toId,
                toId: r.fromId,
                viaPoints: reversedVia,
                rawCoords: reversedCoords,
                curveArch: flippedArch,
                transitOptions: undefined,
                selectedTransitOptionId: undefined,
              }
            : r
        )
      );

      // Re-route for road/transit so one-way streets & transit directions stay accurate
      if (edge.mode === 'transit' || edge.mode === 'road') {
        const newFrom = nodesRef.current.find((n) => n.id === edge.toId);
        const newTo = nodesRef.current.find((n) => n.id === edge.fromId);
        if (newFrom && newTo) {
          window.setTimeout(() => {
            hydrateEdgeRoute(
              id,
              edge.mode,
              [[newFrom.lng, newFrom.lat], ...reversedVia, [newTo.lng, newTo.lat]],
              edge.transitPreference
            );
          }, 0);
        }
      }
      showToast('已反转该路段起终点方向');
    },
    [hydrateEdgeRoute, pushUndo, showToast]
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
          prev.map((r) => (r.id === edgeId ? { ...r, transitPreference: preference } : r))
        );
        await hydrateEdgeRoute(edgeId, 'transit', undefined, preference);
        return;
      }

      setRoutes((prev) =>
        prev.map((r) =>
          r.id === edgeId
            ? { ...r, transitPreference: preference, loading: true, error: undefined }
            : r
        )
      );

      const options = await fetchTransitCandidateOptions(
        [[from.lng, from.lat], ...edge.viaPoints, [to.lng, to.lat]],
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

      if (existing.mode !== 'free-curve' && existing.mode !== 'flight') {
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

      if (commit && targetEdge && targetEdge.mode !== 'free-curve' && targetEdge.mode !== 'flight') {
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

      if (existing.mode !== 'free-curve' && existing.mode !== 'flight') {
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

  // Single-day focus toggle + smooth crop-aware zoom
  const handleToggleFocusDay = useCallback(
    (day: number | null) => {
      setFocusedDay(day);
      if (day === null) {
        if (nodesRef.current.length > 0) fitNodesInsideCrop(nodesRef.current);
        return;
      }
      const linkedIds = new Set<string>();
      for (const r of routesRef.current) {
        if (r.day === day) {
          linkedIds.add(r.fromId);
          linkedIds.add(r.toId);
        }
      }
      const dayNodes = nodesRef.current.filter((n) => n.day === day || linkedIds.has(n.id));
      if (dayNodes.length > 0) {
        fitNodesInsideCrop(dayNodes);
      }
    },
    [fitNodesInsideCrop]
  );

  const applyProjectData = useCallback(
    (proj: ProjectData, toastMsg: string, forceRefetch = false) => {
      pushUndo();
      setPendingDraft(null);
      setFocusedDay(null);
      setTitle(proj.title);
      setNodes(proj.nodes);
      setRoutes(proj.routes);
      setStyleConfig((prev) => ({
        ...proj.style,
        mapboxToken: prev.mapboxToken,
        basemapProvider: prev.basemapProvider,
      }));
      setSelectedNodeId(null);
      setSelectedRouteId(null);
      setConnectFromId(null);
      if (proj.viewport) {
        mapRef.current?.flyTo({
          center: proj.viewport.center,
          zoom: proj.viewport.zoom,
          duration: 680,
        });
      }
      window.setTimeout(() => hydrateMissingRoutes(proj.routes, forceRefetch), 150);
      showToast(toastMsg);
    },
    [hydrateMissingRoutes, pushUndo, showToast]
  );

  const handleClearAll = useCallback(() => {
    pushUndo();
    clearRecoveryDraft();
    setPendingDraft(null);
    setFocusedDay(null);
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
    setIsDirty(false);
    showToast('已新建空白画布，可用顶部搜索框或「导入」快速建图');
  }, [pushUndo, showToast]);

  const handleSaveJson = useCallback(() => {
    const compact = serializeProjectCompact({
      version: 2,
      title,
      viewport,
      nodes,
      routes,
      style: styleConfig,
    });
    const blob = new Blob([JSON.stringify(compact, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFilename(title, 'travel-route')}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setIsDirty(false);
    clearRecoveryDraft();
    showToast('压缩工程文件已保存 (.json)');
  }, [nodes, routes, showToast, styleConfig, title, viewport]);

  // Unified Import Modal callbacks
  const handleOpenProjectFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const proj = parseProjectJsonText(text, file.name);
        applyProjectData(proj, `已打开工程「${proj.title}」`, false);
        setIsDirty(false);
      } catch {
        showToast('读取工程文件失败，请确认 .json 格式正确');
      }
    },
    [applyProjectData, showToast]
  );

  const handleMergeProjectFiles = useCallback(
    async (
      files: File[],
      options: { appendDays: boolean; dedupeNearbyStops: boolean }
    ) => {
      try {
        const parsedList: ProjectData[] = [];
        for (const f of files) {
          parsedList.push(parseProjectJsonText(await f.text(), f.name));
        }
        pushUndo();
        setPendingDraft(null);
        const merged = mergeProjectData(nodesRef.current, routesRef.current, parsedList, options);
        setNodes(merged.nodes);
        setRoutes(merged.routes);
        setFocusedDay(null);
        window.setTimeout(() => {
          fitNodesInsideCrop(merged.nodes);
          hydrateMissingRoutes(merged.routes, false);
        }, 120);
        showToast(
          `已合并 ${files.length} 个工程（新增 ${merged.addedNodes} 站 · ${merged.addedRoutes} 段路线）`
        );
      } catch {
        showToast('合并工程失败，请确认所选文件均为有效 .json');
      }
    },
    [fitNodesInsideCrop, hydrateMissingRoutes, pushUndo, showToast]
  );

  const handleImportTrackFiles = useCallback(
    async (files: File[], mode: RouteMode) => {
      try {
        const incomingNodes: MapNode[] = [];
        const incomingRoutes: RouteEdge[] = [];
        for (const f of files) {
          const parsed = parseExternalTrackFile(await f.text(), f.name, mode);
          incomingNodes.push(...parsed.nodes);
          incomingRoutes.push(...parsed.routes);
        }
        if (incomingNodes.length === 0 && incomingRoutes.length === 0) {
          showToast('未在文件中识别到有效坐标或轨迹');
          return;
        }
        pushUndo();
        setPendingDraft(null);
        const nextNodes = [...nodesRef.current, ...incomingNodes];
        const nextRoutes = [...routesRef.current, ...incomingRoutes];
        setNodes(nextNodes);
        setRoutes(nextRoutes);
        window.setTimeout(() => fitNodesInsideCrop(nextNodes), 100);
        showToast(
          `已导入轨迹：${incomingNodes.length} 个端点 · ${incomingRoutes.length} 段轨迹`
        );
      } catch {
        showToast('轨迹解析失败，请确认格式为 GPX / KML / GeoJSON');
      }
    },
    [fitNodesInsideCrop, pushUndo, showToast]
  );

  const handleBatchImportPlaces = useCallback(
    async (
      rawText: string,
      options: { mode: RouteMode; autoConnect: boolean },
      onProgress: (done: number, total: number, currentName: string) => void
    ) => {
      const items = parseBatchPlaceText(rawText);
      if (items.length === 0) {
        showToast('未识别到有效地点名称');
        return;
      }

      const createdNodes: MapNode[] = [];
      const failedNames: string[] = [];
      let bias: LngLat = viewport.center;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        onProgress(i, items.length, item.name);
        const matches = await searchPlaces(item.name, {
          biasCenter: bias,
          mapboxToken: styleRef.current.mapboxToken,
        });
        const best = matches[0];
        if (!best) {
          failedNames.push(item.name);
          continue;
        }
        bias = [best.lng, best.lat];
        const icon = inferNodeIcon(item.name, best.category);
        createdNodes.push({
          id: uid('n'),
          name: item.name,
          lng: best.lng,
          lat: best.lat,
          tier: i === 0 || i === items.length - 1 ? 'major' : 'minor',
          icon: icon !== 'dot' ? icon : undefined,
          day: item.day,
          labelOffset: [12, 2],
          labelAnchor: 'start',
        });
        onProgress(i + 1, items.length, item.name);
        // Gentle throttle to stay friendly with free Nominatim/Photon APIs
        if (i < items.length - 1) {
          await new Promise((r) => window.setTimeout(r, 260));
        }
      }

      if (createdNodes.length === 0) {
        showToast('未能定位到输入地名，请检查名称或尝试中英文标准地名');
        return;
      }

      pushUndo();
      setPendingDraft(null);
      const isArc = options.mode === 'free-curve' || options.mode === 'flight';
      const createdRoutes: RouteEdge[] = [];
      if (options.autoConnect && createdNodes.length >= 2) {
        for (let i = 0; i < createdNodes.length - 1; i++) {
          const a = createdNodes[i];
          const b = createdNodes[i + 1];
          createdRoutes.push({
            id: uid('r'),
            fromId: a.id,
            toId: b.id,
            mode: options.mode,
            day: b.day ?? a.day,
            viaPoints: [],
            rawCoords: [],
            transitPreference: options.mode === 'transit' ? 'all' : undefined,
            curveArch:
              options.mode === 'flight'
                ? 0.24
                : options.mode === 'free-curve'
                  ? 0.18
                  : undefined,
            loading: !isArc,
          });
        }
      }

      const nextNodes = [...nodesRef.current, ...createdNodes];
      const nextRoutes = [...routesRef.current, ...createdRoutes];
      setNodes(nextNodes);
      setRoutes(nextRoutes);

      window.setTimeout(() => {
        fitNodesInsideCrop(nextNodes);
        if (createdRoutes.length > 0) hydrateMissingRoutes(createdRoutes, false);
      }, 120);

      showToast(
        failedNames.length > 0
          ? `已批量添加 ${createdNodes.length} 站（未找到：${failedNames.slice(0, 3).join('、')}）`
          : `已批量定位 ${createdNodes.length} 站${createdRoutes.length > 0 ? `并规划 ${createdRoutes.length} 段路线` : ''}`
      );
    },
    [fitNodesInsideCrop, hydrateMissingRoutes, pushUndo, showToast, viewport.center]
  );

  // In-app custom style presets (stored in localStorage, no extra files)
  const handleSaveCustomTheme = useCallback(
    (name: string) => {
      const s = styleRef.current;
      const preset: CustomThemePreset = {
        id: uid('theme'),
        name,
        createdAt: Date.now(),
        patch: {
          routeColor: s.routeColor,
          routeGlowColor: s.routeGlowColor,
          routeWidth: s.routeWidth,
          routeGlowStrength: s.routeGlowStrength,
          smoothness: s.smoothness,
          nodeCoreColor: s.nodeCoreColor,
          nodeGlowColor: s.nodeGlowColor,
          majorDotRadius: s.majorDotRadius,
          minorDotRadius: s.minorDotRadius,
          labelColor: s.labelColor,
          majorFontSize: s.majorFontSize,
          minorFontSize: s.minorFontSize,
          fontFamily: s.fontFamily,
          basemapLandColor: s.basemapLandColor,
          basemapWaterColor: s.basemapWaterColor,
          basemapRoadOpacity: s.basemapRoadOpacity,
          basemapRailOpacity: s.basemapRailOpacity,
          basemapBoundaryOpacity: s.basemapBoundaryOpacity,
          basemapCoastlineOpacity: s.basemapCoastlineOpacity,
        },
      };
      setCustomThemes((prev) => {
        const next = [...prev, preset];
        saveCustomThemes(next);
        return next;
      });
      setStyleConfig((prev) => ({ ...prev, themeId: preset.id }));
      showToast(`已保存应用内风格预设「${name}」`);
    },
    [showToast]
  );

  const handleDeleteCustomTheme = useCallback(
    (id: string) => {
      setCustomThemes((prev) => {
        const next = prev.filter((t) => t.id !== id);
        saveCustomThemes(next);
        return next;
      });
      showToast('已删除自定义风格预设');
    },
    [showToast]
  );

  const handleUploadFont = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        const fontName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
        const face = new FontFace(fontName, buf, { weight: '400 600' });
        await face.load();
        document.fonts.add(face);
        await persistCustomFont(fontName, buf);
        setCustomFonts((prev) => (prev.includes(fontName) ? prev : [...prev, fontName]));
        setStyleConfig((prev) => ({ ...prev, fontFamily: fontName }));
        showToast(`已加载并保存字体「${fontName}」`);
      } catch {
        showToast('字体文件加载失败，请确认格式为 .ttf/.otf/.woff2');
      }
    },
    [showToast]
  );

  const handleRemoveCustomFont = useCallback(
    async (name: string) => {
      await removePersistedCustomFont(name);
      setCustomFonts((prev) => prev.filter((f) => f !== name));
      setStyleConfig((prev) =>
        prev.fontFamily === name ? { ...prev, fontFamily: 'LXGW WenKai' } : prev
      );
      showToast(`已移除自定义字体「${name}」`);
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
          filename: `${sanitizeFilename(title, 'route-map')}_${scale}x.png`,
        });
        showToast(`已导出 ${scale}x 真高清 PNG 成品图`);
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
          filename: `${sanitizeFilename(title, 'route-map')}_layered.svg`,
        });
        showToast('已导出完整分层 SVG（含图例与装饰层）');
      } catch (err) {
        console.error(err);
        showToast('SVG 导出失败，请检查控制台日志');
      }
    },
    [showToast, title]
  );

  const handleChangeStyle = useCallback((patch: Partial<StyleConfig>) => {
    setStyleConfig((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  }, []);

  const handleChangeHud = useCallback((patch: Partial<MapHudConfig>) => {
    setStyleConfig((prev) => ({
      ...prev,
      hud: { ...prev.hud, ...patch },
    }));
    setIsDirty(true);
  }, []);

  const highlightDay = hoveredDay ?? focusedDay;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0b0d] text-zinc-100 font-ui overflow-hidden">
      <TopBar
        title={title}
        onChangeTitle={(t) => {
          setTitle(t);
          setIsDirty(true);
        }}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onLoadSample={() =>
          applyProjectData(
            createHongKongSample(),
            '已载入香港三日示例，正在规划港铁 / 巴士 / 步行路线…',
            true
          )
        }
        onClearAll={handleClearAll}
        onSaveJson={handleSaveJson}
        onOpenImportModal={() => setImportModalOpen(true)}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar
          nodes={nodes}
          routes={routes}
          selectedNodeId={selectedNodeId}
          selectedRouteId={selectedRouteId}
          focusedDay={focusedDay}
          globalSmoothness={styleConfig.smoothness}
          daysOverride={styleConfig.hud.daysOverride}
          colorByDay={styleConfig.hud.colorByDay}
          onSelectNode={setSelectedNodeId}
          onSelectRoute={setSelectedRouteId}
          onHoverDay={setHoveredDay}
          onToggleFocusDay={handleToggleFocusDay}
          onUpdateNode={handleUpdateNode}
          onCommitNodeCoords={handleCommitNodeCoords}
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
            showToast('请点击另一个站点以完成连线（支持往返）');
          }}
          onAutoLayoutLabels={handleAutoLayoutLabels}
          onUpdateRoute={handleUpdateRoute}
          onReverseRoute={handleReverseRoute}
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
          currentZoom={viewport.zoom}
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
          highlightDay={highlightDay}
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
          onBeforeDrag={pushUndo}
          onUpdateNodePos={handleUpdateNodePos}
          onUpdateNodeLabelOffset={handleUpdateNodeLabelOffset}
          onInsertViaPoint={handleInsertViaPoint}
          onMoveViaPoint={handleMoveViaPoint}
          onRemoveViaPoint={handleRemoveViaPoint}
          onViewportChange={(center, zoom) => setViewport({ center, zoom })}
          onMapReady={(m) => {
            mapRef.current = m;
          }}
          onCropRectChange={setCropRect}
        />

        <RightPanel
          styleConfig={styleConfig}
          cropRect={cropRect}
          customThemes={customThemes}
          customFonts={customFonts}
          onChangeStyle={handleChangeStyle}
          onChangeHud={handleChangeHud}
          onSaveCustomTheme={handleSaveCustomTheme}
          onDeleteCustomTheme={handleDeleteCustomTheme}
          onExportPng={handleExportPng}
          onExportSvg={handleExportSvg}
          onUploadFont={handleUploadFont}
          onRemoveCustomFont={handleRemoveCustomFont}
        />
      </div>

      {/* Subtle Unsaved Draft Recovery Pill (only on blank canvas if a draft exists) */}
      {pendingDraft && nodes.length === 0 && routes.length === 0 && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-zinc-950/95 border border-amber-300/45 text-xs text-zinc-200 shadow-2xl backdrop-blur-md">
          <span className="text-zinc-300">
            发现未保存草稿「{pendingDraft.project.title}」（{pendingDraft.project.nodes.length} 站）
          </span>
          <button
            type="button"
            onClick={() => {
              const draft = pendingDraft.project;
              setPendingDraft(null);
              applyProjectData(draft, `已恢复草稿「${draft.title}」`, false);
            }}
            className="px-2.5 py-0.5 rounded-full bg-amber-300/20 hover:bg-amber-300/30 border border-amber-300/50 text-amber-100 font-medium transition"
          >
            恢复
          </button>
          <button
            type="button"
            onClick={() => {
              clearRecoveryDraft();
              setPendingDraft(null);
            }}
            className="text-zinc-500 hover:text-zinc-300 transition"
          >
            忽略
          </button>
        </div>
      )}

      {/* Unified Import Modal (Open JSON / Merge JSON / GPX-KML-GeoJSON / Batch Places) */}
      <ImportModal
        open={importModalOpen}
        defaultRouteMode={defaultRouteMode}
        onClose={() => setImportModalOpen(false)}
        onOpenProjectFile={handleOpenProjectFile}
        onMergeProjectFiles={handleMergeProjectFiles}
        onImportTrackFiles={handleImportTrackFiles}
        onBatchImportPlaces={handleBatchImportPlaces}
      />

      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900/95 border border-amber-300/40 text-xs text-amber-100 shadow-2xl backdrop-blur-md pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
