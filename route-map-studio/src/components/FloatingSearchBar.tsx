import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Loader2,
  X,
  Star,
  Circle,
  LocateFixed,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { LngLat, SearchResult } from '../types';
import { searchPlaces } from '../engine/geocoding';

interface FloatingSearchBarProps {
  biasCenter: LngLat;
  mapboxToken: string;
  showReferenceLabels: boolean;
  onToggleReferenceLabels: () => void;
  onPreviewResult: (result: SearchResult | null) => void;
  onFlyToResult: (result: SearchResult) => void;
  onAddNodeFromSearch: (result: SearchResult, tier: 'major' | 'minor') => void;
}

export const FloatingSearchBar: React.FC<FloatingSearchBarProps> = ({
  biasCenter,
  mapboxToken,
  showReferenceLabels,
  onToggleReferenceLabels,
  onPreviewResult,
  onFlyToResult,
  onAddNodeFromSearch,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Cmd/Ctrl + K focuses the map search bar immediately
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        onPreviewResult(null);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [onPreviewResult]);

  // Debounced live autocomplete search biased to current viewport center
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      onPreviewResult(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      try {
        const list = await searchPlaces(q, {
          biasCenter,
          mapboxToken,
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted) {
          setResults(list);
          setOpen(true);
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 280);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, mapboxToken]);

  const handleSelectAdd = (r: SearchResult, tier: 'major' | 'minor') => {
    onAddNodeFromSearch(r, tier);
    setQuery('');
    setResults([]);
    setOpen(false);
    onPreviewResult(null);
  };

  return (
    <div
      ref={containerRef}
      className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 flex items-start gap-2 w-[min(520px,calc(100%-32px))]"
    >
      <div className="relative flex-1">
        <div className="flex items-center bg-zinc-950/92 backdrop-blur-md border border-zinc-700/80 focus-within:border-amber-300/70 rounded-xl shadow-2xl px-3 py-2 transition">
          {loading ? (
            <Loader2 className="w-4 h-4 text-amber-300 animate-spin shrink-0 mr-2" />
          ) : (
            <Search className="w-4 h-4 text-zinc-400 shrink-0 mr-2" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="精准搜索地铁站 / 景点 / 地名，或粘贴经纬度 (⌘K)"
            className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                onPreviewResult(null);
              }}
              className="p-0.5 text-zinc-500 hover:text-zinc-200 transition ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Live Autocomplete Results */}
        {open && query.trim() && (
          <div className="mt-1.5 rounded-xl bg-zinc-950/96 backdrop-blur-xl border border-zinc-800 shadow-2xl overflow-hidden max-h-80 overflow-y-auto divide-y divide-zinc-800/70">
            {results.length === 0 && !loading ? (
              <div className="px-4 py-4 text-xs text-zinc-500 text-center">
                未找到匹配地点，可尝试输入英文/繁体地名，或直接粘贴坐标（如 22.2819, 114.1588）
              </div>
            ) : (
              results.map((r) => (
                <div
                  key={r.id}
                  onMouseEnter={() => onPreviewResult(r)}
                  onMouseLeave={() => onPreviewResult(null)}
                  className="px-3 py-2.5 hover:bg-zinc-900/90 transition flex items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onFlyToResult(r)}
                    className="min-w-0 flex-1 text-left"
                    title="点击定位到该处查看位置"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-zinc-100 truncate">
                        {r.name}
                      </span>
                      {r.category && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-800 text-amber-200/85 shrink-0">
                          {r.category}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                      {r.displayName}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onFlyToResult(r)}
                      className="p-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-100 transition"
                      title="仅定位查看"
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAdd(r, 'major')}
                      className="px-2 py-1 rounded-md bg-amber-300/20 hover:bg-amber-300/30 border border-amber-300/40 text-amber-100 text-[11px] font-medium flex items-center gap-1 transition"
                      title="标记为主要目的地"
                    >
                      <Star className="w-3 h-3 fill-current" />
                      <span>主要</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAdd(r, 'minor')}
                      className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[11px] flex items-center gap-1 transition"
                      title="标记为次要目的地"
                    >
                      <Circle className="w-2.5 h-2.5 fill-current" />
                      <span>次要</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Quick Reference Labels Toggle (Super handy for HK MTR/Streets pinning!) */}
      <button
        type="button"
        onClick={onToggleReferenceLabels}
        className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs backdrop-blur-md shadow-xl transition whitespace-nowrap ${
          showReferenceLabels
            ? 'bg-amber-300/20 border-amber-300/60 text-amber-100'
            : 'bg-zinc-950/90 border-zinc-700/80 text-zinc-300 hover:text-white hover:border-zinc-600'
        }`}
        title="开启后在底图显示地铁站与区域参考名，方便精准打点（导出时建议关闭）"
      >
        {showReferenceLabels ? (
          <Eye className="w-3.5 h-3.5 text-amber-200" />
        ) : (
          <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
        )}
        <span>参考地名</span>
      </button>
    </div>
  );
};
