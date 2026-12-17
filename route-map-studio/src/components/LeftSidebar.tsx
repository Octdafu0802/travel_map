import React, { useState } from 'react';
import {
  Search,
  Star,
  Circle,
  Trash2,
  Route as RouteIcon,
  Sparkles,
  RefreshCw,
  Loader2,
  Plus,
  Compass,
  GitBranch,
  MapPin,
} from 'lucide-react';
import type {
  LabelDirection,
  MapNode,
  RouteEdge,
  RouteMode,
  SearchResult,
} from '../types';
import { searchPlaces } from '../engine/geocoding';
import { directionToOffset } from '../presets/hokurikuSample';

interface LeftSidebarProps {
  nodes: MapNode[];
  routes: RouteEdge[];
  selectedNodeId: string | null;
  selectedRouteId: string | null;
  globalSmoothness: number;
  mapboxToken: string;
  onSelectNode: (id: string | null) => void;
  onSelectRoute: (id: string | null) => void;
  onAddNodeFromSearch: (result: SearchResult, tier: 'major' | 'minor') => void;
  onUpdateNode: (id: string, patch: Partial<MapNode>) => void;
  onDeleteNode: (id: string) => void;
  onFlyToNode: (node: MapNode) => void;
  onStartConnectFrom: (nodeId: string) => void;
  onUpdateRoute: (id: string, patch: Partial<RouteEdge>, refetchRoad?: boolean) => void;
  onDeleteRoute: (id: string) => void;
  onRefetchAllRoutes: () => void;
}

const DIRECTIONS: Array<{ dir: LabelDirection; symbol: string; title: string }> = [
  { dir: 'top-left', symbol: '↖', title: '左上' },
  { dir: 'top', symbol: '↑', title: '正上' },
  { dir: 'top-right', symbol: '↗', title: '右上' },
  { dir: 'left', symbol: '←', title: '左侧' },
  { dir: 'right', symbol: '→', title: '右侧' },
  { dir: 'bottom-left', symbol: '↙', title: '左下' },
  { dir: 'bottom', symbol: '↓', title: '正下' },
  { dir: 'bottom-right', symbol: '↘', title: '右下' },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  nodes,
  routes,
  selectedNodeId,
  selectedRouteId,
  globalSmoothness,
  mapboxToken,
  onSelectNode,
  onSelectRoute,
  onAddNodeFromSearch,
  onUpdateNode,
  onDeleteNode,
  onFlyToNode,
  onStartConnectFrom,
  onUpdateRoute,
  onDeleteRoute,
  onRefetchAllRoutes,
}) => {
  const [activeTab, setActiveTab] = useState<'nodes' | 'routes'>('nodes');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [addTier, setAddTier] = useState<'major' | 'minor'>('major');

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const selectedRoute = selectedRouteId
    ? routes.find((r) => r.id === selectedRouteId) ?? null
    : null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const list = await searchPlaces(query, mapboxToken);
      setResults(list);
    } finally {
      setSearching(false);
    }
  };

  return (
    <aside className="w-[296px] h-full bg-[#111114] border-r border-zinc-800/80 flex flex-col shrink-0 z-10">
      {/* Place Search Box */}
      <div className="p-3 border-b border-zinc-800/80">
        <form onSubmit={handleSearch} className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索地名添加（如 金沢 / Kyoto）"
            className="w-full bg-zinc-900/90 border border-zinc-800 rounded-lg pl-8 pr-14 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/60 transition"
          />
          <button
            type="submit"
            disabled={searching}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 transition"
          >
            {searching ? <Loader2 className="w-3 h-3 animate-spin" /> : '搜索'}
          </button>
        </form>

        {/* Tier switch for search-added nodes */}
        <div className="flex items-center justify-between mt-2 text-[11px] text-zinc-400">
          <span>搜索落点等级</span>
          <div className="flex items-center gap-1 bg-zinc-900 rounded-md p-0.5 border border-zinc-800/80">
            <button
              type="button"
              onClick={() => setAddTier('major')}
              className={`px-2 py-0.5 rounded text-[11px] transition ${
                addTier === 'major'
                  ? 'bg-amber-300/20 text-amber-200 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              主要
            </button>
            <button
              type="button"
              onClick={() => setAddTier('minor')}
              className={`px-2 py-0.5 rounded text-[11px] transition ${
                addTier === 'minor'
                  ? 'bg-zinc-700/80 text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              次要
            </button>
          </div>
        </div>

        {/* Search Results Dropdown */}
        {results.length > 0 && (
          <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 divide-y divide-zinc-800/70">
            {results.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  onAddNodeFromSearch(r, addTier);
                  setResults([]);
                  setQuery('');
                }}
                className="w-full text-left px-2.5 py-2 hover:bg-zinc-800/70 transition flex items-start gap-2"
              >
                <Plus className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs text-zinc-100 font-medium truncate">{r.name}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{r.displayName}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tabs: Destinations vs Routes */}
      <div className="grid grid-cols-2 border-b border-zinc-800/80 text-xs">
        <button
          onClick={() => setActiveTab('nodes')}
          className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
            activeTab === 'nodes'
              ? 'border-amber-300 text-amber-100 bg-zinc-900/40'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>目的地 ({nodes.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('routes')}
          className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
            activeTab === 'routes'
              ? 'border-amber-300 text-amber-100 bg-zinc-900/40'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>路线段 ({routes.length})</span>
        </button>
      </div>

      {/* Selected Item Quick Inspector */}
      {selectedNode && (
        <div className="p-3 bg-zinc-900/65 border-b border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-200/90">编辑选中目的地</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onStartConnectFrom(selectedNode.id)}
                className="px-2 py-0.5 rounded bg-amber-300/15 hover:bg-amber-300/25 text-amber-200 text-[11px] transition"
                title="从此站出发连线到另一站"
              >
                从此连线
              </button>
              <button
                onClick={() => onDeleteNode(selectedNode.id)}
                className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-300 transition"
                title="删除此目的地"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={selectedNode.name}
            onChange={(e) => onUpdateNode(selectedNode.id, { name: e.target.value })}
            className="w-full bg-zinc-950 border border-zinc-700/80 rounded-md px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-300/70"
            placeholder="显示地名"
          />

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onUpdateNode(selectedNode.id, { tier: 'major' })}
              className={`flex-1 py-1 rounded-md text-xs flex items-center justify-center gap-1 border transition ${
                selectedNode.tier === 'major'
                  ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Star className="w-3 h-3 fill-current" />
              主要目的地
            </button>
            <button
              onClick={() => onUpdateNode(selectedNode.id, { tier: 'minor' })}
              className={`flex-1 py-1 rounded-md text-xs flex items-center justify-center gap-1 border transition ${
                selectedNode.tier === 'minor'
                  ? 'bg-zinc-700/60 border-zinc-500 text-zinc-100'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Circle className="w-2.5 h-2.5 fill-current" />
              次要目的地
            </button>
          </div>

          {/* 8-direction label placement */}
          <div>
            <div className="text-[10px] text-zinc-400 mb-1 flex items-center justify-between">
              <span>标签方位（也可直接在地图拖动文字）</span>
            </div>
            <div className="grid grid-cols-8 gap-1">
              {DIRECTIONS.map((d) => (
                <button
                  key={d.dir}
                  title={d.title}
                  onClick={() => {
                    const { offset, anchor } = directionToOffset(
                      d.dir,
                      selectedNode.tier === 'major'
                    );
                    onUpdateNode(selectedNode.id, {
                      labelOffset: offset,
                      labelAnchor: anchor,
                    });
                  }}
                  className="py-1 rounded bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-amber-200 transition"
                >
                  {d.symbol}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {selectedRoute && (
        <div className="p-3 bg-zinc-900/65 border-b border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-sky-300 truncate pr-2">
              {nodeMap.get(selectedRoute.fromId)?.name ?? '?'} →{' '}
              {nodeMap.get(selectedRoute.toId)?.name ?? '?'}
            </span>
            <button
              onClick={() => onDeleteRoute(selectedRoute.id)}
              className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-300 transition shrink-0"
              title="删除此路段"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mode Toggle: Road vs Free Curve */}
          <div className="grid grid-cols-2 gap-1.5">
            {(['road', 'free-curve'] as RouteMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() =>
                  onUpdateRoute(
                    selectedRoute.id,
                    { mode },
                    mode === 'road' && selectedRoute.rawCoords.length < 2
                  )
                }
                className={`py-1.5 rounded-md text-xs flex items-center justify-center gap-1 border transition ${
                  selectedRoute.mode === mode
                    ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {mode === 'road' ? (
                  <>
                    <RouteIcon className="w-3 h-3" />
                    真实公路
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3 h-3" />
                    自由贝塞尔
                  </>
                )}
              </button>
            ))}
          </div>

          {selectedRoute.mode === 'road' ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>单段有机平滑度</span>
                <span className="font-mono text-zinc-200">
                  {Math.round((selectedRoute.smoothness ?? globalSmoothness) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={selectedRoute.smoothness ?? globalSmoothness}
                onChange={(e) =>
                  onUpdateRoute(selectedRoute.id, { smoothness: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-300"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>弧度弯曲（无途径点时）</span>
                <span className="font-mono text-zinc-200">
                  {(selectedRoute.curveArch ?? 0.16).toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={-0.55}
                max={0.55}
                step={0.02}
                value={selectedRoute.curveArch ?? 0.16}
                onChange={(e) =>
                  onUpdateRoute(selectedRoute.id, { curveArch: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-0.5">
            <span>途径控制点：{selectedRoute.viaPoints.length} 个（双击路线新增）</span>
            {selectedRoute.viaPoints.length > 0 && (
              <button
                onClick={() =>
                  onUpdateRoute(
                    selectedRoute.id,
                    { viaPoints: [] },
                    selectedRoute.mode === 'road'
                  )
                }
                className="text-amber-300/80 hover:text-amber-200"
              >
                清除
              </button>
            )}
          </div>
        </div>
      )}

      {/* List Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {activeTab === 'nodes' ? (
          nodes.length === 0 ? (
            <div className="text-center py-10 px-4 text-xs text-zinc-500 space-y-2">
              <Compass className="w-6 h-6 mx-auto text-zinc-600" />
              <p>暂无目的地</p>
              <p className="text-[11px] text-zinc-600">
                可在上方搜索地名，或选择底部「地图打点」直接点击地图
              </p>
            </div>
          ) : (
            nodes.map((node) => {
              const selected = node.id === selectedNodeId;
              return (
                <div
                  key={node.id}
                  onClick={() => {
                    onSelectNode(node.id);
                    onSelectRoute(null);
                  }}
                  onDoubleClick={() => onFlyToNode(node)}
                  className={`group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition border ${
                    selected
                      ? 'bg-amber-300/12 border-amber-300/40 text-zinc-100'
                      : 'bg-transparent border-transparent hover:bg-zinc-900/80 text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`shrink-0 rounded-full ${
                        node.tier === 'major'
                          ? 'w-2.5 h-2.5 bg-amber-200 shadow-[0_0_8px_#f3a845]'
                          : 'w-1.5 h-1.5 bg-amber-300/80'
                      }`}
                    />
                    <span
                      className={`truncate ${
                        node.tier === 'major' ? 'text-xs font-medium text-white' : 'text-xs text-zinc-300'
                      }`}
                    >
                      {node.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateNode(node.id, {
                          tier: node.tier === 'major' ? 'minor' : 'major',
                        });
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] transition ${
                        node.tier === 'major'
                          ? 'bg-amber-300/20 text-amber-200'
                          : 'bg-zinc-800/80 text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="点击切换主要/次要"
                    >
                      {node.tier === 'major' ? '主要' : '次要'}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNode(node.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-300 transition"
                      title="删除"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )
        ) : (
          <>
            {routes.length > 0 && (
              <div className="px-1 pb-1 flex justify-end">
                <button
                  onClick={onRefetchAllRoutes}
                  className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-amber-200 transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>重新获取全部道路轨迹</span>
                </button>
              </div>
            )}
            {routes.length === 0 ? (
              <div className="text-center py-10 px-4 text-xs text-zinc-500 space-y-2">
                <RouteIcon className="w-6 h-6 mx-auto text-zinc-600" />
                <p>暂无连线</p>
                <p className="text-[11px] text-zinc-600">
                  切换底部「连接路线」模式，依次点击两个站点即可生成有机路线
                </p>
              </div>
            ) : (
              routes.map((edge) => {
                const from = nodeMap.get(edge.fromId);
                const to = nodeMap.get(edge.toId);
                const selected = edge.id === selectedRouteId;
                return (
                  <div
                    key={edge.id}
                    onClick={() => {
                      onSelectRoute(edge.id);
                      onSelectNode(null);
                    }}
                    className={`group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition border ${
                      selected
                        ? 'bg-sky-400/12 border-sky-400/40 text-zinc-100'
                        : 'bg-transparent border-transparent hover:bg-zinc-900/80 text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {edge.loading ? (
                        <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
                      ) : edge.mode === 'road' ? (
                        <RouteIcon className="w-3.5 h-3.5 text-amber-300/85 shrink-0" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      )}
                      <span className="text-xs truncate">
                        {from?.name ?? '?'} → {to?.name ?? '?'}
                      </span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRoute(edge.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-300 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </aside>
  );
};
