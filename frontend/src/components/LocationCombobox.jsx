import React, { useState, useRef, useEffect } from 'react';
import { MapPin, Plus, X, Check, ChevronDown } from 'lucide-react';

/**
 * 自由标签式库位输入/选择组件：
 * - 支持直接输入任意新库位名称（自动创建）
 * - 支持从已有库位标签列表过滤点选
 * - 支持清空置为未分配
 */
export default function LocationCombobox({
  value = '',
  onChange,
  locations = [],
  placeholder = '输入新库位或下拉选择 (如: A盒-03, 0603阻容本)',
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value || '');
  const containerRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const trimmed = query.trim();
  const filtered = locations.filter((loc) =>
    loc.name.toLowerCase().includes(trimmed.toLowerCase())
  );
  const exactExists = locations.some(
    (loc) => loc.name.toLowerCase() === trimmed.toLowerCase()
  );

  const handleSelect = (name) => {
    setQuery(name);
    onChange(name);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <MapPin
          className={`absolute left-2.5 text-slate-400 pointer-events-none ${
            compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
          }`}
        />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full rounded-lg border border-slate-300 bg-white pl-8 pr-12 text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
            compact ? 'py-1 text-xs' : 'py-2 text-sm'
          }`}
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {query && (
            <button
              type="button"
              onClick={() => handleSelect('')}
              title="清空库位"
              className="p-1 text-slate-400 hover:text-slate-600 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="p-1 text-slate-400 hover:text-slate-600 rounded"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {trimmed && !exactExists && (
            <button
              type="button"
              onClick={() => handleSelect(trimmed)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-indigo-600 hover:bg-indigo-50"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>新建并使用库位标签：「{trimmed}」</span>
            </button>
          )}

          {filtered.length > 0 ? (
            filtered.map((loc) => {
              const selected = loc.name.toLowerCase() === (value || '').toLowerCase();
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => handleSelect(loc.name)}
                  className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-slate-50 ${
                    selected ? 'bg-indigo-50/70 font-medium text-indigo-700' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate">{loc.name}</span>
                  <span className="ml-2 flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
                    <span>{loc.component_count ?? 0}种</span>
                    {selected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                  </span>
                </button>
              );
            })
          ) : (
            !trimmed && (
              <div className="px-3 py-2 text-xs text-slate-400">
                暂无历史库位，直接在输入框打字即可创建第一个库位标签
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
