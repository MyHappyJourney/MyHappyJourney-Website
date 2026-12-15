'use client';

import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';

interface MayaDatePickerProps {
  nights?: number | null;
  disabled?: boolean;
  onSelectDate: (isoDate: string) => void;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toIsoDate(year: number, monthIdx: number, day: number): string {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatReadable(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

export function MayaDatePicker({ nights, disabled = false, onSelectDate }: MayaDatePickerProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () => toIsoDate(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [pickedIso, setPickedIso] = useState<string | null>(null);

  const monthLabel = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });
  }, [viewYear, viewMonth]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const grid: Array<{ day: number; iso: string; disabled: boolean } | null> = [];
    for (let i = 0; i < startOffset; i++) grid.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      grid.push({ day: d, iso, disabled: iso < todayIso });
    }
    return grid;
  }, [viewYear, viewMonth, todayIso]);

  const endIso = useMemo(() => {
    if (!pickedIso || !nights || nights < 1) return null;
    const dt = new Date(`${pickedIso}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + nights);
    return dt.toISOString().slice(0, 10);
  }, [pickedIso, nights]);

  const canGoPrev =
    viewYear > today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth > today.getMonth());

  function prevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div
      className="w-full rounded-2xl bg-white border border-blue-100 shadow-[0_8px_24px_rgba(6,28,74,0.08)] p-3 space-y-2.5 animate-[mhjFadeUp_200ms_ease-out]"
      aria-label="Choose arrival date"
    >
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
        <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#00449E]">
          <CalendarIcon size={14} className="text-[#0066D6]" />
          <span>{monthLabel}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={prevMonth}
            disabled={!canGoPrev || disabled}
            aria-label="Previous month"
            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 hover:bg-blue-50 disabled:opacity-30 cursor-pointer border-0 bg-transparent"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            onClick={nextMonth}
            disabled={disabled}
            aria-label="Next month"
            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 hover:bg-blue-50 cursor-pointer border-0 bg-transparent"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-0.5">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {cells.map((cell, idx) => {
          if (!cell) return <div key={`empty-${idx}`} />;
          const isStart = pickedIso === cell.iso;
          const isInStay = Boolean(pickedIso && endIso && cell.iso > pickedIso && cell.iso <= endIso);
          const isToday = cell.iso === todayIso;
          return (
            <button
              key={cell.iso}
              type="button"
              disabled={cell.disabled || disabled}
              onClick={() => setPickedIso(cell.iso)}
              className={`h-7 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer border-0 ${
                isStart
                  ? 'bg-[#0052B4] text-white font-bold shadow-xs'
                  : isInStay
                    ? 'bg-blue-50 text-[#00449E] font-semibold'
                    : isToday
                      ? 'bg-slate-100 text-[#0052B4] font-bold ring-1 ring-blue-200'
                      : 'bg-transparent text-slate-700 hover:bg-blue-50/70'
              } disabled:text-slate-300 disabled:hover:bg-transparent disabled:cursor-not-allowed`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      {pickedIso && (
        <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-600 leading-tight">
            <span className="font-semibold text-slate-900">{formatReadable(pickedIso)}</span>
            {endIso ? <span className="text-slate-500"> → {formatReadable(endIso)}</span> : null}
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectDate(pickedIso)}
            className="rounded-xl bg-[#0052B4] hover:bg-[#00449E] text-white px-3 py-1.5 text-[11.5px] font-semibold shadow-xs transition-colors cursor-pointer border-0 shrink-0"
          >
            Confirm Date
          </button>
        </div>
      )}
    </div>
  );
}
