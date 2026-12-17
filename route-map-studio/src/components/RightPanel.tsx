import React, { useState } from 'react';
import {
  Download,
  FileCode2,
  Palette,
  Sliders,
  Map as MapIcon,
  Type,
  Upload,
  KeyRound,
  Loader2,
  Crop,
  LayoutTemplate,
} from 'lucide-react';
import type { AspectRatio, HudCorner, MapHudConfig, StyleConfig } from '../types';
import { FONT_PRESETS, THEME_PRESETS } from '../presets/mapStyle';

interface RightPanelProps {
  styleConfig: StyleConfig;
  onChangeStyle: (patch: Partial<StyleConfig>) => void;
  onChangeHud: (patch: Partial<MapHudConfig>) => void;
  onExportPng: (scale: number) => Promise<void>;
  onExportSvg: (includeBasemap: boolean) => Promise<void>;
  customFontLoaded: string | null;
  onUploadFont: (file: File) => Promise<void>;
}

const RATIOS: Array<{ id: AspectRatio; label: string }> = [
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '3:4', label: '3:4' },
  { id: '16:9', label: '16:9' },
  { id: 'free', label: '自由' },
];

const CORNERS: Array<{ id: HudCorner; label: string }> = [
  { id: 'top-left', label: '左上' },
  { id: 'top-right', label: '右上' },
  { id: 'bottom-left', label: '左下' },
  { id: 'bottom-right', label: '右下' },
];

export const RightPanel: React.FC<RightPanelProps> = ({
  styleConfig,
  onChangeStyle,
  onChangeHud,
  onExportPng,
  onExportSvg,
  customFontLoaded,
  onUploadFont,
}) => {
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingSvg, setExportingSvg] = useState(false);
  const [pngScale, setPngScale] = useState<number>(2);
  const [svgIncludeBasemap, setSvgIncludeBasemap] = useState<boolean>(true);
  const [showMapboxConfig, setShowMapboxConfig] = useState<boolean>(false);

  const hud = styleConfig.hud;

  const handlePng = async () => {
    setExportingPng(true);
    try {
      await onExportPng(pngScale);
    } finally {
      setExportingPng(false);
    }
  };

  const handleSvg = async () => {
    setExportingSvg(true);
    try {
      await onExportSvg(svgIncludeBasemap);
    } finally {
      setExportingSvg(false);
    }
  };

  return (
    <aside className="w-[318px] h-full bg-[#111114] border-l border-zinc-800/80 flex flex-col shrink-0 z-10">
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {/* 1. Trip Info & Poster HUD (Days, Distance, Legend) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <LayoutTemplate className="w-3.5 h-3.5 text-amber-300" />
              <span>行程天数 / 里程与图例</span>
            </div>
            <button
              onClick={() => onChangeHud({ showPosterHud: !hud.showPosterHud })}
              className={`text-[10px] px-2 py-0.5 rounded-full border transition ${
                hud.showPosterHud
                  ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500'
              }`}
            >
              {hud.showPosterHud ? '显示角标' : '已隐藏'}
            </button>
          </div>

          {hud.showPosterHud && (
            <div className="space-y-2 bg-zinc-950/70 border border-zinc-800/80 rounded-lg p-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={hud.subtitle}
                  onChange={(e) => onChangeHud({ subtitle: e.target.value })}
                  placeholder="副标题（如 HONG KONG）"
                  className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/60"
                />
                <input
                  type="text"
                  value={hud.dateRange}
                  onChange={(e) => onChangeHud({ dateRange: e.target.value })}
                  placeholder="日期（如 2026.05.01-03）"
                  className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/60"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <div className="grid grid-cols-4 gap-1 flex-1">
                  {CORNERS.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onChangeHud({ corner: c.id })}
                      className={`py-1 rounded text-[10px] border transition ${
                        hud.corner === c.id
                          ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <div className="flex rounded border border-zinc-800 overflow-hidden shrink-0">
                  {(['zh', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      onClick={() => onChangeHud({ language: lang })}
                      className={`px-2 py-1 text-[10px] transition ${
                        hud.language === lang
                          ? 'bg-amber-300/20 text-amber-100'
                          : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {lang === 'zh' ? '中' : 'EN'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-0.5">
                <span>自定义总天数（留空自动计算）</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={hud.daysOverride ?? ''}
                  onChange={(e) =>
                    onChangeHud({
                      daysOverride: e.target.value ? parseInt(e.target.value, 10) : undefined,
                    })
                  }
                  placeholder="自动"
                  className="w-16 bg-zinc-900 border border-zinc-800 rounded px-2 py-0.5 text-[11px] text-right text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[11px]">
                <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hud.showStats}
                    onChange={(e) => onChangeHud({ showStats: e.target.checked })}
                    className="accent-amber-300"
                  />
                  <span>天数/总里程</span>
                </label>
                <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hud.showLegend}
                    onChange={(e) => onChangeHud({ showLegend: e.target.checked })}
                    className="accent-amber-300"
                  />
                  <span>显示图例</span>
                </label>
              </div>
            </div>
          )}

          {/* Route visualization switches */}
          <div className="grid grid-cols-1 gap-1.5 text-[11px]">
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>在路线旁显示分段里程 (km)</span>
              <input
                type="checkbox"
                checked={hud.showRouteDistances}
                onChange={(e) => onChangeHud({ showRouteDistances: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>区分交通线型（步行虚点 / 铁路 / 渡轮）</span>
              <input
                type="checkbox"
                checked={hud.differentiateModes}
                onChange={(e) => onChangeHud({ differentiateModes: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>按天数微调路线色阶（Day 1, 2, 3…）</span>
              <input
                type="checkbox"
                checked={hud.colorByDay}
                onChange={(e) => onChangeHud({ colorByDay: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
          </div>
        </section>

        {/* 2. Theme Presets */}
        <section className="space-y-2 pt-1 border-t border-zinc-800/70">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <Palette className="w-3.5 h-3.5 text-amber-300" />
            <span>风格主题</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {THEME_PRESETS.map((theme) => {
              const active = styleConfig.themeId === theme.id;
              return (
                <button
                  key={theme.id}
                  onClick={() => onChangeStyle(theme.patch)}
                  className={`text-left p-2 rounded-lg border transition ${
                    active
                      ? 'bg-zinc-900 border-amber-300/70'
                      : 'bg-zinc-950/60 border-zinc-800/80 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className="w-3 h-3 rounded-full border border-white/15 shrink-0"
                      style={{ background: theme.patch.basemapLandColor }}
                    />
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{
                        background: theme.patch.routeColor,
                        boxShadow: `0 0 6px ${theme.patch.routeGlowColor}`,
                      }}
                    />
                    <span className="text-xs font-medium text-zinc-100 truncate">
                      {theme.name}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate">{theme.subtitle}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Organic Curve & Glow Controls */}
        <section className="space-y-3 pt-1 border-t border-zinc-800/70">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <Sliders className="w-3.5 h-3.5 text-amber-300" />
            <span>有机曲线与光效</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">曲线平滑度（钢笔手绘感）</span>
              <span className="font-mono text-amber-200">
                {Math.round(styleConfig.smoothness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={styleConfig.smoothness}
              onChange={(e) => onChangeStyle({ smoothness: parseFloat(e.target.value) })}
              className="w-full accent-amber-300"
            />
            <div className="flex justify-between text-[10px] text-zinc-500">
              <span>精准轨道/路网</span>
              <span>城市建议 55%</span>
              <span>极简弧线</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>线宽</span>
                <span className="font-mono text-zinc-200">
                  {styleConfig.routeWidth.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={4.5}
                step={0.1}
                value={styleConfig.routeWidth}
                onChange={(e) => onChangeStyle({ routeWidth: parseFloat(e.target.value) })}
                className="w-full accent-amber-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>光晕强度</span>
                <span className="font-mono text-zinc-200">
                  {Math.round(styleConfig.routeGlowStrength * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.4}
                step={0.05}
                value={styleConfig.routeGlowStrength}
                onChange={(e) =>
                  onChangeStyle({ routeGlowStrength: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <label className="flex flex-col gap-1 text-[10px] text-zinc-400">
              <span>路线主色</span>
              <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-1">
                <input
                  type="color"
                  value={styleConfig.routeColor}
                  onChange={(e) => onChangeStyle({ routeColor: e.target.value })}
                  className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[10px] text-zinc-300 uppercase">
                  {styleConfig.routeColor.slice(1, 7)}
                </span>
              </div>
            </label>
            <label className="flex flex-col gap-1 text-[10px] text-zinc-400">
              <span>发光色调</span>
              <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-1">
                <input
                  type="color"
                  value={styleConfig.routeGlowColor}
                  onChange={(e) =>
                    onChangeStyle({
                      routeGlowColor: e.target.value,
                      nodeGlowColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[10px] text-zinc-300 uppercase">
                  {styleConfig.routeGlowColor.slice(1, 7)}
                </span>
              </div>
            </label>
            <label className="flex flex-col gap-1 text-[10px] text-zinc-400">
              <span>文字颜色</span>
              <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-1">
                <input
                  type="color"
                  value={styleConfig.labelColor}
                  onChange={(e) => onChangeStyle({ labelColor: e.target.value })}
                  className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[10px] text-zinc-300 uppercase">
                  {styleConfig.labelColor.slice(1, 7)}
                </span>
              </div>
            </label>
          </div>
        </section>

        {/* 4. Typography */}
        <section className="space-y-3 pt-1 border-t border-zinc-800/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Type className="w-3.5 h-3.5 text-amber-300" />
              <span>标注与字体</span>
            </div>
            <label className="flex items-center gap-1 text-[11px] text-amber-200/80 hover:text-amber-200 cursor-pointer transition">
              <Upload className="w-3 h-3" />
              <span>导入字体</span>
              <input
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadFont(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            {FONT_PRESETS.map((fp) => {
              const active = styleConfig.fontFamily === fp.family;
              return (
                <button
                  key={fp.id}
                  onClick={() => onChangeStyle({ fontFamily: fp.family })}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-zinc-900 border-amber-300/70 text-zinc-100'
                      : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded ${
                          active
                            ? 'bg-amber-300/20 text-amber-200'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {fp.langTag}
                      </span>
                      <span className="text-xs font-medium truncate">{fp.label}</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
                      {fp.description}
                    </div>
                  </div>
                  <span
                    className="text-sm text-amber-100/90 shrink-0"
                    style={{ fontFamily: `"${fp.family}", serif` }}
                  >
                    {fp.preview}
                  </span>
                </button>
              );
            })}

            {customFontLoaded && (
              <button
                onClick={() => onChangeStyle({ fontFamily: customFontLoaded })}
                className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-center justify-between gap-2 ${
                  styleConfig.fontFamily === customFontLoaded
                    ? 'bg-zinc-900 border-amber-300/70 text-zinc-100'
                    : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-400/20 text-sky-200">
                    自定义
                  </span>
                  <span className="text-xs font-medium truncate">{customFontLoaded}</span>
                </div>
                <span
                  className="text-sm text-amber-100/90 shrink-0"
                  style={{ fontFamily: `"${customFontLoaded}", serif` }}
                >
                  Aa 旅
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>主要字号</span>
                <span className="font-mono text-zinc-200">{styleConfig.majorFontSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={30}
                step={1}
                value={styleConfig.majorFontSize}
                onChange={(e) => onChangeStyle({ majorFontSize: parseInt(e.target.value, 10) })}
                className="w-full accent-amber-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>次要字号</span>
                <span className="font-mono text-zinc-200">{styleConfig.minorFontSize}px</span>
              </div>
              <input
                type="range"
                min={10}
                max={22}
                step={1}
                value={styleConfig.minorFontSize}
                onChange={(e) => onChangeStyle({ minorFontSize: parseInt(e.target.value, 10) })}
                className="w-full accent-amber-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>主要光点</span>
                <span className="font-mono text-zinc-200">
                  {styleConfig.majorDotRadius.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={9}
                step={0.2}
                value={styleConfig.majorDotRadius}
                onChange={(e) => onChangeStyle({ majorDotRadius: parseFloat(e.target.value) })}
                className="w-full accent-amber-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>次要光点</span>
                <span className="font-mono text-zinc-200">
                  {styleConfig.minorDotRadius.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={2.2}
                max={7}
                step={0.2}
                value={styleConfig.minorDotRadius}
                onChange={(e) => onChangeStyle({ minorDotRadius: parseFloat(e.target.value) })}
                className="w-full accent-amber-300"
              />
            </div>
          </div>
        </section>

        {/* 5. Basemap & Crop Frame */}
        <section className="space-y-3 pt-1 border-t border-zinc-800/70">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <MapIcon className="w-3.5 h-3.5 text-amber-300" />
            <span>底图肌理与画幅</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] text-zinc-400 mb-1">
              <Crop className="w-3 h-3" />
              <span>裁剪画幅</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {RATIOS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => onChangeStyle({ aspectRatio: r.id })}
                  className={`py-1.5 rounded text-[11px] border transition ${
                    styleConfig.aspectRatio === r.id
                      ? 'bg-amber-300/20 border-amber-300/60 text-amber-100 font-medium'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>路网</span>
                <span className="font-mono text-zinc-200">
                  {Math.round(styleConfig.basemapRoadOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={styleConfig.basemapRoadOpacity}
                onChange={(e) =>
                  onChangeStyle({ basemapRoadOpacity: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>铁轨/地铁</span>
                <span className="font-mono text-zinc-200">
                  {Math.round((styleConfig.basemapRailOpacity ?? 0.65) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={styleConfig.basemapRailOpacity ?? 0.65}
                onChange={(e) =>
                  onChangeStyle({ basemapRailOpacity: parseFloat(e.target.value) })
                }
                className="w-full accent-emerald-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>边界线</span>
                <span className="font-mono text-zinc-200">
                  {Math.round(styleConfig.basemapBoundaryOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={styleConfig.basemapBoundaryOpacity}
                onChange={(e) =>
                  onChangeStyle({ basemapBoundaryOpacity: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-300"
              />
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 overflow-hidden">
            <button
              onClick={() => setShowMapboxConfig((v) => !v)}
              className="w-full flex items-center justify-between px-2.5 py-2 text-[11px] text-zinc-400 hover:text-zinc-200 transition"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3 h-3 text-zinc-500" />
                <span>
                  底图源：{styleConfig.basemapProvider === 'mapbox' ? 'Mapbox' : 'OpenFreeMap（免费）'}
                </span>
              </span>
              <span className="text-[10px] text-zinc-500">
                {showMapboxConfig ? '收起' : '配置'}
              </span>
            </button>
            {showMapboxConfig && (
              <div className="px-2.5 pb-2.5 space-y-2 border-t border-zinc-800/60 pt-2">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() => onChangeStyle({ basemapProvider: 'openfreemap' })}
                    className={`py-1 rounded text-[11px] border transition ${
                      styleConfig.basemapProvider === 'openfreemap'
                        ? 'bg-amber-300/15 border-amber-300/60 text-amber-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    OpenFreeMap
                  </button>
                  <button
                    onClick={() => onChangeStyle({ basemapProvider: 'mapbox' })}
                    className={`py-1 rounded text-[11px] border transition ${
                      styleConfig.basemapProvider === 'mapbox'
                        ? 'bg-amber-300/15 border-amber-300/60 text-amber-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    Mapbox Token
                  </button>
                </div>
                {styleConfig.basemapProvider === 'mapbox' && (
                  <input
                    type="password"
                    value={styleConfig.mapboxToken}
                    onChange={(e) => onChangeStyle({ mapboxToken: e.target.value })}
                    placeholder="粘贴你的 pk.eyJ1... Token"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/70"
                  />
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Sticky Export Footer */}
      <div className="p-3.5 border-t border-zinc-800/90 bg-[#0d0d10] space-y-2.5">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span>PNG 分辨率倍率</span>
          <div className="flex gap-1">
            {[2, 3, 4].map((s) => (
              <button
                key={s}
                onClick={() => setPngScale(s)}
                className={`px-2 py-0.5 rounded text-[11px] border transition ${
                  pngScale === s
                    ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handlePng}
          disabled={exportingPng}
          className="w-full py-2.5 rounded-lg bg-gradient-to-r from-amber-200 to-amber-300 hover:from-amber-100 hover:to-amber-200 text-zinc-950 font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/10 transition disabled:opacity-60"
        >
          {exportingPng ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>导出超清 PNG 成品图</span>
        </button>

        <div className="space-y-1.5">
          <button
            onClick={handleSvg}
            disabled={exportingSvg}
            className="w-full py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 text-xs font-medium flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {exportingSvg ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileCode2 className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>导出分层 SVG（Figma / AI）</span>
          </button>
          <label className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500 cursor-pointer">
            <input
              type="checkbox"
              checked={svgIncludeBasemap}
              onChange={(e) => setSvgIncludeBasemap(e.target.checked)}
              className="accent-amber-300 rounded"
            />
            <span>SVG 内嵌暗色底图图层</span>
          </label>
        </div>
      </div>
    </aside>
  );
};
