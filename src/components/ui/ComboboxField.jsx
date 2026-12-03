import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  LuChevronsUpDown,
  LuSearch,
  LuPlus,
  LuCheck
} from 'react-icons/lu';

const ComboboxField = ({
  label,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option...',
  searchPlaceholder,
  emptyMessage = 'No matching options.',
  allowCreate = true,
  icon: Icon,
  maxLength = 40,
  disabled = false
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const formattedOptions = useMemo(
    () =>
      options.map((item) =>
        typeof item === 'string' ? { label: item, value: item } : item
      ),
    [options]
  );

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setSearch('');
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const currentValue = value ? String(value) : '';
  const selectedOption = formattedOptions.find(
    (opt) => opt.value.toLowerCase() === currentValue.toLowerCase()
  );
  const displayLabel = selectedOption ? selectedOption.label : currentValue;

  const trimmedSearch = search.trim();
  const query = trimmedSearch.toLowerCase();

  const filtered = formattedOptions.filter((opt) => {
    const matchesValue = opt.value.toLowerCase().includes(query);
    const matchesLabel =
      typeof opt.label === 'string' && opt.label.toLowerCase().includes(query);
    return matchesValue || matchesLabel;
  });

  const hasExactMatch = formattedOptions.some(
    (opt) =>
      opt.value.toLowerCase() === query ||
      (typeof opt.label === 'string' && opt.label.toLowerCase() === query)
  );

  const canCreate = allowCreate && trimmedSearch.length > 0 && !hasExactMatch;
  const resolvedSearchPlaceholder =
    searchPlaceholder ||
    (allowCreate ? 'Search or type to add...' : 'Type to search...');

  const handleSelect = (val) => {
    const next = val.trim();
    const finalVal =
      typeof maxLength === 'number' ? next.slice(0, maxLength) : next;
    onChange(finalVal);
    setSearch('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      {label && (
        <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block">
          {label}
        </label>
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border text-[13px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          open
            ? 'border-amber-500 dark:border-amber-400/60 ring-2 ring-amber-500/10'
            : 'border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15]'
        } ${
          currentValue
            ? 'text-slate-900 dark:text-white'
            : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {Icon && <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />}
          <span className="truncate">{displayLabel || placeholder}</span>
        </div>
        <LuChevronsUpDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-[#151A25] rounded-2xl border border-slate-200 dark:border-white/[0.12] shadow-xl overflow-hidden">
          {/* Search Input with Icon */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 dark:border-white/[0.07]">
            <LuSearch className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              maxLength={maxLength}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filtered.length > 0 && hasExactMatch) {
                    handleSelect(filtered[0].value);
                  } else if (canCreate) {
                    handleSelect(trimmedSearch);
                  } else if (filtered.length > 0) {
                    handleSelect(filtered[0].value);
                  }
                }
              }}
              placeholder={resolvedSearchPlaceholder}
              className="w-full bg-transparent text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          {/* Options List */}
          <div className="max-h-44 overflow-y-auto p-1">
            {filtered.length === 0 && !canCreate && (
              <div className="py-4 px-3 text-center text-[12px] text-slate-400 dark:text-slate-500">
                {emptyMessage}
              </div>
            )}

            {filtered.map((opt) => {
              const isSelected =
                opt.value.toLowerCase() === currentValue.toLowerCase();
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full px-2.5 py-2 rounded-lg text-left text-[12.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <LuCheck className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}

            {canCreate && (
              <button
                type="button"
                onClick={() => handleSelect(trimmedSearch)}
                className="w-full mt-0.5 px-2.5 py-2 rounded-lg text-left text-[12.5px] font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100 dark:border-white/[0.06]"
              >
                <LuPlus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Add &ldquo;{trimmedSearch}&rdquo;
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ComboboxField;
