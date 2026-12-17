import React, { useCallback, useEffect, useRef, useState } from 'react';
import type maplibregl from 'maplibre-gl';
import type {
  LngLat,
  MapNode,
  ProjectData,
  RouteEdge,
  RouteMode,
  SearchResult,
  StyleConfig,
  ToolMode,
} from './types';
import { createHokurikuSample, DEFAULT_STYLE } from './presets/hokurikuSample';
import { fetchRoadGeometry } from './engine/routing';
import { exportHighResPng, exportLayeredSvg, type CropRect } from './engine/exporter';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { MapCanvas } from './components/MapCanvas';
import { RightPanel } from './components/RightPanel';

const STORAGE_KEY = 'routemap-studio-project-v1';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadInitialProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectData;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.nodes)) {
        return {
          ...parsed,
          style: { ...DEFAULT_STYLE, ...parsed.style },
        };
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return createHokurikuSample();
}

export default function App() {
  const initialRef = useRef<ProjectData>(loadInitialProject());

  const [title, setTitle] = useState(initialRef.current.title);
  const [nodes, setNodes] = useState<MapNode[]>(initialRef.current.nodes);
  const [routes, setRoutes] = useState<RouteEdge[]>(initialRef.current.routes);
  const [styleConfig, setStyleConfig] = useState<StyleConfig>(initialRef.current.style);
  const [viewport, setViewport] = useState(initialRef.current.viewport);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [defaultRouteMode, setDefaultRouteMode] = useState<RouteMode>('road');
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
    }, 2600);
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

  // Persist to localStorage (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const payload: ProjectData = {
        version: 1,
        title,
        viewport,
        nodes,
        routes: routes.map(({ loading, error, ...rest }) => rest),
        style: styleConfig,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // quota exceeded, ignore
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [title, viewport, nodes, routes, styleConfig]);

  // Fetch road geometry for a single edge
  const hydrateEdgeRoad = useCallback(
    async (edgeId: string, customWaypoints?: LngLat[]) => {
      const edge = routesRef.current.find((r) => r.id === edgeId);
      if (!edge) return;
      const from = nodesRef.current.find((n) => n.id === edge.fromId);
      const to = nodesRef.current.find((n) => n.id === edge.toId);
      if (!from || !to) return;

      const waypoints: LngLat[] = customWaypoints ?? [
        [from.lng, from.lat],
        ...edge.viaPoints,
        [to.lng, to.lat],
      ];

      setRoutes((prev) =>
        prev.map((r) => (r.id === edgeId ? { ...r, loading: true, error: undefined } : r))
      );

      const res = await fetchRoadGeometry(waypoints, styleRef.current.mapboxToken);

      setRoutes((prev) =>
        prev.map((r) =>
          r.id === edgeId
            ? {
                ...r,
                rawCoords: res.coords,
                loading: false,
                error: res.error,
              }
            : r
        )
      );
    },
    []
  );

  // Hydrate all road routes lacking cached geometry (with gentle concurrency = 3)
  const hydrateMissingRoutes = useCallback(
    async (targetRoutes?: RouteEdge[], forceAll = false) => {
      const list = (targetRoutes ?? routesRef.current).filter(
        (r) => r.mode === 'road' && (forceAll || r.rawCoords.length < 2)
      );
      if (list.length === 0) return;

      const queue = [...list];
      const workers = Array.from({ length: 3 }, async () => {
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item) break;
          await hydrateEdgeRoad(item.id);
        }
      });
      await Promise.all(workers);
    },
    [hydrateEdgeRoad]
  );

  // On initial mount, hydrate any road edges that don't yet have cached geometry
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
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA';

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

  // Node Actions
  const handleMapClickAddNode = useCallback(
    (lng: number, lat: number) => {
      pushUndo();
      const newNode: MapNode = {
        id: uid('n'),
        name: `站点 ${nodesRef.current.length + 1}`,
        lng,
        lat,
        tier: 'minor',
        labelOffset: [12, 2],
        labelAnchor: 'start',
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(newNode.id);
      setSelectedRouteId(null);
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
        zoom: Math.max(mapRef.current.getZoom(), 7.5),
        duration: 650,
      });
      showToast(`已添加「${result.name}」`);
    },
    [pushUndo, showToast]
  );

  const handleUpdateNode = useCallback((id: string, patch: Partial<MapNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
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
          (r) => r.mode === 'road' && (r.fromId === nodeId || r.toId === nodeId)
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
            hydrateEdgeRoad(r.id, [[from.lng, from.lat], ...r.viaPoints, [to.lng, to.lat]]);
          }
        });
      }
    },
    [hydrateEdgeRoad]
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

  // Route Actions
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
      const newEdge: RouteEdge = {
        id,
        fromId,
        toId,
        mode: defaultRouteMode,
        viaPoints: [],
        rawCoords: [],
        curveArch: defaultRouteMode === 'free-curve' ? 0.16 : undefined,
        loading: defaultRouteMode === 'road',
      };
      setRoutes((prev) => [...prev, newEdge]);
      setSelectedRouteId(id);
      setSelectedNodeId(null);

      if (defaultRouteMode === 'road') {
        const from = nodesRef.current.find((n) => n.id === fromId);
        const to = nodesRef.current.find((n) => n.id === toId);
        if (from && to) {
          window.setTimeout(() => {
            hydrateEdgeRoad(id, [
              [from.lng, from.lat],
              [to.lng, to.lat],
            ]);
          }, 0);
        }
      }
    },
    [defaultRouteMode, hydrateEdgeRoad, pushUndo, showToast]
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
        // Chain connect smoothly from the newly reached node
        setConnectFromId(nodeId);
      }
    },
    [connectFromId, createConnection]
  );

  const handleUpdateRoute = useCallback(
    (id: string, patch: Partial<RouteEdge>, refetchRoad = false) => {
      setRoutes((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      if (refetchRoad) {
        window.setTimeout(() => hydrateEdgeRoad(id), 0);
      }
    },
    [hydrateEdgeRoad]
  );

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
      pushUndo();
      let updatedVia: LngLat[] = [];
      let isRoad = false;
      let fromId = '';
      let toId = '';

      setRoutes((prev) =>
        prev.map((r) => {
          if (r.id !== routeId) return r;
          const nextVia = [...r.viaPoints];
          nextVia.splice(insertIndex, 0, lngLat);
          updatedVia = nextVia;
          isRoad = r.mode === 'road';
          fromId = r.fromId;
          toId = r.toId;
          return { ...r, viaPoints: nextVia };
        })
      );
      setSelectedRouteId(routeId);
      setSelectedNodeId(null);

      if (isRoad) {
        const from = nodesRef.current.find((n) => n.id === fromId);
        const to = nodesRef.current.find((n) => n.id === toId);
        if (from && to) {
          window.setTimeout(() => {
            hydrateEdgeRoad(routeId, [[from.lng, from.lat], ...updatedVia, [to.lng, to.lat]]);
          }, 0);
        }
      }
      showToast('已插入控制点，可拖动塑形（右键删除）');
    },
    [hydrateEdgeRoad, pushUndo, showToast]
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

      if (commit && targetEdge && targetEdge.mode === 'road') {
        const from = nodesRef.current.find((n) => n.id === targetEdge!.fromId);
        const to = nodesRef.current.find((n) => n.id === targetEdge!.toId);
        if (from && to) {
          hydrateEdgeRoad(routeId, [[from.lng, from.lat], ...updatedVia, [to.lng, to.lat]]);
        }
      }
    },
    [hydrateEdgeRoad]
  );

  const handleRemoveViaPoint = useCallback(
    (routeId: string, viaIndex: number) => {
      pushUndo();
      let updatedVia: LngLat[] = [];
      let isRoad = false;
      let fromId = '';
      let toId = '';

      setRoutes((prev) =>
        prev.map((r) => {
          if (r.id !== routeId) return r;
          const nextVia = r.viaPoints.filter((_, idx) => idx !== viaIndex);
          updatedVia = nextVia;
          isRoad = r.mode === 'road';
          fromId = r.fromId;
          toId = r.toId;
          return { ...r, viaPoints: nextVia };
        })
      );

      if (isRoad) {
        const from = nodesRef.current.find((n) => n.id === fromId);
        const to = nodesRef.current.find((n) => n.id === toId);
        if (from && to) {
          window.setTimeout(() => {
            hydrateEdgeRoad(routeId, [[from.lng, from.lat], ...updatedVia, [to.lng, to.lat]]);
          }, 0);
        }
      }
    },
    [hydrateEdgeRoad, pushUndo]
  );

  // Project Load / Save / Reset
  const handleLoadSample = useCallback(() => {
    pushUndo();
    const sample = createHokurikuSample();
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
    showToast('已载入北陆示例路线，正在获取真实公路曲线…');
  }, [hydrateMissingRoutes, pushUndo, showToast]);

  const handleClearAll = useCallback(() => {
    pushUndo();
    setTitle('我的旅行路线');
    setNodes([]);
    setRoutes([]);
    setSelectedNodeId(null);
    setSelectedRouteId(null);
    setConnectFromId(null);
    showToast('画布已清空，可搜索地名或点击地图打点');
  }, [pushUndo, showToast]);

  const handleSaveJson = useCallback(() => {
    const data: ProjectData = {
      version: 1,
      title,
      viewport,
      nodes,
      routes: routes.map(({ loading, error, ...rest }) => rest),
      style: { ...styleConfig, mapboxToken: '' }, // Don't leak personal token into shared JSON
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
          mapboxToken: prev.mapboxToken,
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

  // Custom Font Upload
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

  // Exports
  const handleExportPng = useCallback(
    async (scale: number) => {
      const map = mapRef.current;
      if (!map) return;
      try {
        await exportHighResPng({
          map,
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

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0b0d] text-zinc-100 font-ui overflow-hidden">
      <TopBar
        title={title}
        onChangeTitle={setTitle}
        canUndo={undoStack.length > 0}
        onUndo={handleUndo}
        onLoadSample={handleLoadSample}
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
          mapboxToken={styleConfig.mapboxToken}
          onSelectNode={setSelectedNodeId}
          onSelectRoute={setSelectedRouteId}
          onAddNodeFromSearch={handleAddNodeFromSearch}
          onUpdateNode={handleUpdateNode}
          onDeleteNode={handleDeleteNode}
          onFlyToNode={(node) =>
            mapRef.current?.flyTo({
              center: [node.lng, node.lat],
              zoom: Math.max(mapRef.current.getZoom(), 8),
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
          onRefetchAllRoutes={() => hydrateMissingRoutes(undefined, true)}
        />

        <MapCanvas
          nodes={nodes}
          routes={routes}
          styleConfig={styleConfig}
          initialViewport={initialRef.current.viewport}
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
          onExportPng={handleExportPng}
          onExportSvg={handleExportSvg}
          customFontLoaded={customFontLoaded}
          onUploadFont={handleUploadFont}
        />
      </div>

      {/* Subtle Toast Banner */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900/95 border border-amber-300/40 text-xs text-amber-100 shadow-2xl backdrop-blur-md pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
