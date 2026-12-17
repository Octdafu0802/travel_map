import React, { useMemo, useState } from 'react';
import {
  Star,
  Circle,
  Trash2,
  Route as RouteIcon,
  Sparkles,
  RefreshCw,
  Loader2,
  Compass,
  GitBranch,
  MapPin,
  TrainFront,
  BusFront,
  Footprints,
  CalendarDays,
  Milestone,
} from 'lucide-react';
import type { LabelDirection, MapNode, RouteEdge, RouteMode } from '../types';
import { directionToOffset } from '../presets/samples';
import { DAY_PALETTE, ROUTE_MODE_META } from '../presets/mapStyle';
import {
  computeTripStats,
  formatDistance,
  formatDistanceCompact,
  getEdgeDistanceKm,
} from '../engine/distance';

interface LeftSidebarProps {
  nodes: MapNode[];
  routes: RouteEdge[];
  selectedNodeId: string | null;
  selectedRouteId: string | null;
  globalSmoothness: number;
  daysOverride?: number;
  colorByDay: boolean;
  onSelectNode: (id: string | null) => void;
  onSelectRoute: (id: string | null) => void;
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

const ALL_MODES: RouteMode[] = ['transit', 'rail', 'walking', 'road', 'free-curve'];

function ModeIcon({ mode, className = 'w-3.5 h-3.5' }: { mode: RouteMode; className?: string }) {
  switch (mode) {
    case 'transit':
      return <BusFront className={`${className} text-amber-300`} />;
    case 'rail':
      return <TrainFront className={`${className} text-emerald-300`} />;
    case 'walking':
      return <Footprints className={`${className} text-sky-300`} />;
    case 'free-curve':
      return <Sparkles className={`${className} text-pink-300`} />;
    case 'road':
    default:
      return <RouteIcon className={`${className} text-amber-200`} />;
  }
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  nodes,
  routes,
  selectedNodeId,
  selectedRouteId,
  globalSmoothness,
  daysOverride,
  colorByDay,
  onSelectNode,
  onSelectRoute,
  onUpdateNode,
  onDeleteNode,
  onFlyToNode,
  onStartConnectFrom,
  onUpdateRoute,
  onDeleteRoute,
  onRefetchAllRoutes,
}) => {
  const [activeTab, setActiveTab] = useState<'nodes' | 'routes'>('routes');

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const selectedRoute = selectedRouteId
    ? routes.find((r) => r.id === selectedRouteId) ?? null
    : null;

  const stats = useMemo(
    () => computeTripStats(nodes, routes, daysOverride),
    [nodes, routes, daysOverride]
  );

  return (
    <aside className="w-[304px] h-full bg-[#111114] border-r border-zinc-800/80 flex flex-col shrink-0 z-10">
      {/* Trip Summary Header Card (Days + Total Distance + Per-Day Breakdown) */}
      <div className="p-3 border-b border-zinc-800/80 bg-zinc-950/60 space-y-2">
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-lg py-1.5 px-1">
            <div className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
              <CalendarDays className="w-3 h-3 text-amber-300/80" />
              <span>行程天数</span>
            </div>
            <div className="text-sm font-semibold text-amber-100 mt-0.5">
              {stats.totalDays} <span className="text-[10px] font-normal text-zinc-400">天</span>
            </div>
          </div>

          <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-lg py-1.5 px-1">
            <div className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
              <Milestone className="w-3 h-3 text-amber-300/80" />
              <span>总里程</span>
            </div>
            <div className="text-sm font-semibold text-amber-100 mt-0.5 truncate">
              {stats.totalDistanceKm < 20
                ? stats.totalDistanceKm.toFixed(1)
                : Math.round(stats.totalDistanceKm)}{' '}
              <span className="text-[10px] font-normal text-zinc-400">km</span>
            </div>
          </div>

          <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-lg py-1.5 px-1">
            <div className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
              <MapPin className="w-3 h-3 text-amber-300/80" />
              <span>目的地</span>
            </div>
            <div className="text-sm font-semibold text-zinc-100 mt-0.5">
              {stats.stopCount} <span className="text-[10px] font-normal text-zinc-400">站</span>
            </div>
          </div>
        </div>

        {/* Per-day distance pills */}
        {stats.dayBreakdown.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {stats.dayBreakdown.map((d) => {
              const col = DAY_PALETTE[(d.day - 1) % DAY_PALETTE.length].stroke;
              return (
                <span
                  key={d.day}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-300"
                >
                  {colorByDay && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: col }}
                    />
                  )}
                  <span className="text-amber-200/90 font-medium">D{d.day}</span>
                  <span className="text-zinc-400">{formatDistanceCompact(d.distanceKm)}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Tabs */}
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

      {/* Selected Node Inspector */}
      {selectedNode && (
        <div className="p-3 bg-zinc-900/70 border-b border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-200/90">编辑选中目的地</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onStartConnectFrom(selectedNode.id)}
                className="px-2 py-0.5 rounded bg-amber-300/15 hover:bg-amber-300/25 text-amber-200 text-[11px] transition"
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
              主要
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
              次要
            </button>
            <select
              value={selectedNode.day ?? ''}
              onChange={(e) =>
                onUpdateNode(selectedNode.id, {
                  day: e.target.value ? parseInt(e.target.value, 10) : undefined,
                })
              }
              className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-amber-300/60"
            >
              <option value="">不限天</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-zinc-400">
            <label className="flex items-center gap-1 bg-zinc-950 border border-zinc-800/80 rounded px-2 py-1">
              <span className="text-zinc-500">纬</span>
              <input
                type="number"
                step="0.0005"
                value={Number(selectedNode.lat.toFixed(5))}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) onUpdateNode(selectedNode.id, { lat: v });
                }}
                className="w-full bg-transparent text-zinc-200 font-mono focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1 bg-zinc-950 border border-zinc-800/80 rounded px-2 py-1">
              <span className="text-zinc-500">经</span>
              <input
                type="number"
                step="0.0005"
                value={Number(selectedNode.lng.toFixed(5))}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) onUpdateNode(selectedNode.id, { lng: v });
                }}
                className="w-full bg-transparent text-zinc-200 font-mono focus:outline-none"
              />
            </label>
          </div>

          <div>
            <div className="text-[10px] text-zinc-400 mb-1">标签方位（或直接拖动地图文字）</div>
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
                    onUpdateNode(selectedNode.id, { labelOffset: offset, labelAnchor: anchor });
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

      {/* Selected Route Inspector */}
      {selectedRoute && (
        <div className="p-3 bg-zinc-900/70 border-b border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-sky-300 truncate">
                {nodeMap.get(selectedRoute.fromId)?.name ?? '?'} →{' '}
                {nodeMap.get(selectedRoute.toId)?.name ?? '?'}
              </div>
              <div className="text-[10px] text-zinc-400 flex items-center gap-2 mt-0.5">
                <span>{formatDistance(getEdgeDistanceKm(selectedRoute, nodeMap), 'zh')}</span>
                {selectedRoute.transitSummary && (
                  <span className="px-1.5 py-0.2 rounded bg-amber-300/15 text-amber-200 font-mono">
                    {selectedRoute.transitSummary}
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={() => onDeleteRoute(selectedRoute.id)}
              className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-300 transition shrink-0"
              title="删除此路段"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 5-Mode Selector */}
          <div className="grid grid-cols-3 gap-1">
            {ALL_MODES.map((mode) => (
              <button
                key={mode}
                onClick={() =>
                  onUpdateRoute(
                    selectedRoute.id,
                    { mode, transitSummary: undefined },
                    mode !== 'free-curve'
                  )
                }
                className={`py-1.5 px-1 rounded-md text-[11px] flex items-center justify-center gap-1 border transition ${
                  selectedRoute.mode === mode
                    ? 'bg-amber-300/20 border-amber-300/60 text-amber-100 font-medium'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
                title={ROUTE_MODE_META[mode].description}
              >
                <ModeIcon mode={mode} className="w-3 h-3 shrink-0" />
                <span className="truncate">{ROUTE_MODE_META[mode].shortLabel}</span>
              </button>
            ))}

            {/* Day picker right in grid */}
            <select
              value={selectedRoute.day ?? ''}
              onChange={(e) =>
                onUpdateRoute(selectedRoute.id, {
                  day: e.target.value ? parseInt(e.target.value, 10) : undefined,
                })
              }
              className="bg-zinc-950 border border-zinc-800 rounded-md px-1.5 py-1 text-[11px] text-amber-100 focus:outline-none focus:border-amber-300/60"
            >
              <option value="">不限天</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
          </div>

          {selectedRoute.error && (
            <div className="text-[10px] text-amber-300/80 bg-amber-500/10 border border-amber-400/20 rounded px-2 py-1">
              {selectedRoute.error}
            </div>
          )}

          {selectedRoute.mode !== 'free-curve' ? (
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
                <span>弧度弯曲</span>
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
                    selectedRoute.mode !== 'free-curve'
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
                在地图顶部搜索地铁站 / 景点，或点击底部「打点」落点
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
                        node.tier === 'major'
                          ? 'text-xs font-medium text-white'
                          : 'text-xs text-zinc-300'
                      }`}
                    >
                      {node.name}
                    </span>
                    {node.day && (
                      <span className="text-[10px] px-1 py-0.2 rounded bg-zinc-800/90 text-zinc-400 shrink-0">
                        D{node.day}
                      </span>
                    )}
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
                    >
                      {node.tier === 'major' ? '主要' : '次要'}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNode(node.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-300 transition"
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
                  <span>重新规划全部轨迹</span>
                </button>
              </div>
            )}
            {routes.length === 0 ? (
              <div className="text-center py-10 px-4 text-xs text-zinc-500 space-y-2">
                <RouteIcon className="w-6 h-6 mx-auto text-zinc-600" />
                <p>暂无连线</p>
                <p className="text-[11px] text-zinc-600">
                  点击底部「连线」并选择公交/铁路/步行/公路，依次点击两站即可
                </p>
              </div>
            ) : (
              routes.map((edge) => {
                const from = nodeMap.get(edge.fromId);
                const to = nodeMap.get(edge.toId);
                const selected = edge.id === selectedRouteId;
                const distKm = getEdgeDistanceKm(edge, nodeMap);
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
                      ) : (
                        <ModeIcon mode={edge.mode} className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs truncate">
                          {from?.name ?? '?'} → {to?.name ?? '?'}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 mt-0.5">
                          {edge.day && (
                            <span className="text-amber-200/80 font-medium">D{edge.day}</span>
                          )}
                          <span>{formatDistanceCompact(distKm)}</span>
                          {edge.transitSummary && (
                            <span className="px-1 rounded bg-zinc-800 text-zinc-300 font-mono truncate max-w-[90px]">
                              {edge.transitSummary}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRoute(edge.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-300 transition shrink-0"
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
