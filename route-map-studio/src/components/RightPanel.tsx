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
  Plus,
  X,
} from 'lucide-react';
import type {
  AspectRatio,
  CustomThemePreset,
  HudCorner,
  HudFontPreference,
  MapHudConfig,
  StyleConfig,
} from '../types';
import { FONT_PRESETS, THEME_PRESETS } from '../presets/mapStyle';
import type { CropRect } from '../engine/exporter';

interface RightPanelProps {
  styleConfig: StyleConfig;
  cropRect: CropRect;
  customThemes: CustomThemePreset[];
  customFonts: string[];
  onChangeStyle: (patch: Partial<StyleConfig>) => void;
  onChangeHud: (patch: Partial<MapHudConfig>) => void;
  onSaveCustomTheme: (name: string) => void;
  onDeleteCustomTheme: (id: string) => void;
  onExportPng: (scale: number) => Promise<void>;
  onExportSvg: (includeBasemap: boolean) => Promise<void>;
  onUploadFont: (file: File) => Promise<void>;
  onRemoveCustomFont: (name: string) => Promise<void>;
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

const HUD_FONT_OPTIONS: Array<{ id: HudFontPreference; label: string; title: string }> = [
  { id: 'auto', label: '自动', title: '中文角标自动匹配霞鹜文楷，避免日文字体缺字' },
  { id: 'LXGW WenKai', label: '文楷', title: '统一使用霞鹜文楷' },
  { id: 'Irohamaru', label: '日明', title: '使用いろはマル圆角明朝' },
  { id: 'Fraunces Soft', label: '英文', title: '使用 Fraunces Soft（中文自动回退文楷）' },
];

export const RightPanel: React.FC<RightPanelProps> = ({
  styleConfig,
  cropRect,
  customThemes,
  customFonts,
  onChangeStyle,
  onChangeHud,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onExportPng,
  onExportSvg,
  onUploadFont,
  onRemoveCustomFont,
}) => {
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingSvg, setExportingSvg] = useState(false);
  const [pngScale, setPngScale] = useState<number>(2);
  const [svgIncludeBasemap, setSvgIncludeBasemap] = useState<boolean>(true);
  const [showMapboxConfig, setShowMapboxConfig] = useState<boolean>(false);
  const [savingTheme, setSavingTheme] = useState<boolean>(false);
  const [themeNameDraft, setThemeNameDraft] = useState<string>('');

  const hud = styleConfig.hud;
  const activeHudFont: HudFontPreference = hud.hudFont ?? 'auto';
  const titleFontSize = hud.titleFontSize ?? 22;
  const outW = Math.round(cropRect.width * pngScale);
  const outH = Math.round(cropRect.height * pngScale);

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

  const submitNewTheme = () => {
    const trimmed = themeNameDraft.trim();
    if (!trimmed) return;
    onSaveCustomTheme(trimmed);
    setThemeNameDraft('');
    setSavingTheme(false);
  };

  return (
    <aside className="w-[318px] h-full bg-[#111114] border-l border-zinc-800/80 flex flex-col shrink-0 z-10">
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {/* 1. Trip Info, Poster HUD & Minimalist Decorations */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <LayoutTemplate className="w-3.5 h-3.5 text-amber-300" />
              <span>角标、图例与极简装饰</span>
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

              {/* Independent HUD font + Title font size */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] text-zinc-400 shrink-0">角标字体</span>
                <div className="grid grid-cols-4 gap-1 flex-1">
                  {HUD_FONT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.title}
                      onClick={() => onChangeHud({ hudFont: opt.id })}
                      className={`py-0.5 rounded text-[10px] border transition ${
                        activeHudFont === opt.id
                          ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                <span className="shrink-0">标题字号</span>
                <input
                  type="range"
                  min={16}
                  max={34}
                  step={1}
                  value={titleFontSize}
                  onChange={(e) => onChangeHud({ titleFontSize: parseInt(e.target.value, 10) })}
                  className="flex-1 accent-amber-300"
                />
                <span className="font-mono text-zinc-300 w-7 text-right">{titleFontSize}</span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>自定义总天数（留空自动）</span>
                <input
                  type="number"
                  min={1}
                  max={999}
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
                <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(hud.showCoordinates)}
                    onChange={(e) => onChangeHud({ showCoordinates: e.target.checked })}
                    className="accent-amber-300"
                  />
                  <span>经纬度坐标</span>
                </label>
                <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(hud.showScaleBar)}
                    onChange={(e) => onChangeHud({ showScaleBar: e.target.checked })}
                    className="accent-amber-300"
                  />
                  <span>极简比例尺</span>
                </label>
              </div>
            </div>
          )}

          {/* Clean route visualization toggles */}
          <div className="grid grid-cols-1 gap-1.5 text-[11px]">
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>沿途微弱方向箭头（适合环线/往返）</span>
              <input
                type="checkbox"
                checked={Boolean(hud.showDirectionArrows)}
                onChange={(e) => onChangeHud({ showDirectionArrows: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>区分 6 种交通线型（公路/公交/铁路/步行…）</span>
              <input
                type="checkbox"
                checked={hud.differentiateModes}
                onChange={(e) => onChangeHud({ differentiateModes: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>按天数微调路线色阶（20 天独立色板）</span>
              <input
                type="checkbox"
                checked={hud.colorByDay}
                onChange={(e) => onChangeHud({ colorByDay: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-zinc-300 cursor-pointer hover:border-zinc-700 transition">
              <span>在路线旁显示分段里程 (km)</span>
              <input
                type="checkbox"
                checked={hud.showRouteDistances}
                onChange={(e) => onChangeHud({ showRouteDistances: e.target.checked })}
                className="accent-amber-300"
              />
            </label>
          </div>
        </section>

        {/* 2. Theme Presets (Built-in + In-App Saved Custom Styles) */}
        <section className="space-y-2 pt-1 border-t border-zinc-800/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Palette className="w-3.5 h-3.5 text-amber-300" />
              <span>风格主题</span>
            </div>
            <button
              type="button"
              onClick={() => setSavingTheme((v) => !v)}
              className="flex items-center gap-0.5 text-[11px] text-amber-200/80 hover:text-amber-200 transition"
              title="将当前配色、线宽、光晕与底图样式保存至应用内预设"
            >
              <Plus className="w-3 h-3" />
              <span>存为预设</span>
            </button>
          </div>

          {savingTheme && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={themeNameDraft}
                onChange={(e) => setThemeNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitNewTheme();
                  if (e.key === 'Escape') setSavingTheme(false);
                }}
                placeholder="输入自定义风格名…"
                className="flex-1 min-w-0 bg-zinc-950 border border-amber-300/50 rounded-md px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={submitNewTheme}
                className="px-2.5 py-1 rounded-md bg-amber-300/20 hover:bg-amber-300/30 border border-amber-300/50 text-amber-100 text-[11px] transition shrink-0"
              >
                保存
              </button>
            </div>
          )}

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

            {customThemes.map((ct) => {
              const active = styleConfig.themeId === ct.id;
              return (
                <div
                  key={ct.id}
                  onClick={() => onChangeStyle({ ...ct.patch, themeId: ct.id })}
                  className={`group relative text-left p-2 rounded-lg border cursor-pointer transition ${
                    active
                      ? 'bg-zinc-900 border-amber-300/70'
                      : 'bg-zinc-950/60 border-zinc-800/80 hover:border-zinc-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomTheme(ct.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 p-0.5 rounded bg-zinc-900/90 text-zinc-400 hover:text-red-300 transition"
                    title="删除此自定义风格"
                  >
                    <X className="w-3 h-3" />
                  </button>
                  <div className="flex items-center gap-1.5 mb-1 pr-3">
                    <span
                      className="w-3 h-3 rounded-full border border-white/15 shrink-0"
                      style={{ background: ct.patch.basemapLandColor ?? '#191919' }}
                    />
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{
                        background: ct.patch.routeColor ?? '#F5EBC8',
                        boxShadow: `0 0 6px ${ct.patch.routeGlowColor ?? '#F0A63E'}`,
                      }}
                    />
                    <span className="text-xs font-medium text-zinc-100 truncate">{ct.name}</span>
                  </div>
                  <div className="text-[10px] text-amber-200/60 truncate">自定义预设</div>
                </div>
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

            {customFonts.map((fontName) => {
              const active = styleConfig.fontFamily === fontName;
              return (
                <div
                  key={fontName}
                  onClick={() => onChangeStyle({ fontFamily: fontName })}
                  className={`group w-full text-left px-2.5 py-2 rounded-lg border cursor-pointer transition flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-zinc-900 border-amber-300/70 text-zinc-100'
                      : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-400/20 text-sky-200 shrink-0">
                      自定义
                    </span>
                    <span className="text-xs font-medium truncate">{fontName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-sm text-amber-100/90"
                      style={{ fontFamily: `"${fontName}", serif` }}
                    >
                      Aa 旅
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveCustomFont(fontName);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-zinc-800 text-zinc-500 hover:text-red-300 transition"
                      title="移除此自定义字体"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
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

          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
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
                <span>海岸线</span>
                <span className="font-mono text-zinc-200">
                  {Math.round((styleConfig.basemapCoastlineOpacity ?? 0.45) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={styleConfig.basemapCoastlineOpacity ?? 0.45}
                onChange={(e) =>
                  onChangeStyle({ basemapCoastlineOpacity: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-300"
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

          {/* Basemap Land & Water color pickers */}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-[10px] text-zinc-400">
              <span>陆地底色</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={styleConfig.basemapLandColor}
                  onChange={(e) => onChangeStyle({ basemapLandColor: e.target.value })}
                  className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-zinc-300 uppercase">
                  {styleConfig.basemapLandColor.slice(1, 7)}
                </span>
              </div>
            </label>
            <label className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-[10px] text-zinc-400">
              <span>水体底色</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={styleConfig.basemapWaterColor}
                  onChange={(e) => onChangeStyle({ basemapWaterColor: e.target.value })}
                  className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-zinc-300 uppercase">
                  {styleConfig.basemapWaterColor.slice(1, 7)}
                </span>
              </div>
            </label>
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
          <div className="flex items-center gap-1.5">
            <span>PNG 倍率</span>
            <span className="font-mono text-[10px] text-zinc-500">
              {outW} × {outH}
            </span>
          </div>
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
          <span>{exportingPng ? '正在渲染高清底图…' : '导出超清 PNG 成品图'}</span>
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
