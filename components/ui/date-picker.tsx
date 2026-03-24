"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// ── Constants ─────────────────────────────────────────────────────────────────
const ITEM_H = 40; // px per item
const PAD    = 2;  // items above/below selected (visible count = PAD*2 + 1 = 5)

const MES_LABELS = [
  "Enero","Febrero","Marzo","Abril","Mayo","Junio",
  "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre",
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function diasEnMes(y: number, m: number): number {
  return new Date(y, m, 0).getDate(); // m is 1-indexed
}

function parseISO(iso: string): { d: number; m: number; y: number } | null {
  if (!iso || iso.length < 10) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d || isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return { d, m, y };
}

function buildISO(d: number, m: number, y: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function displayFecha(d: number, m: number, y: number): string {
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

// ── SpinnerColumn ─────────────────────────────────────────────────────────────
interface ColProps {
  items:     number[];
  selected:  number;
  onSelect:  (val: number) => void;
  format?:   (v: number) => string;
  disabled?: boolean;
}

function SpinnerColumn({ items, selected, onSelect, format, disabled }: ColProps) {
  const ref          = useRef<HTMLDivElement>(null);
  const debounceRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScroll   = useRef(false);

  const scrollToIdx = useCallback((idx: number, behavior: ScrollBehavior = "smooth") => {
    ref.current?.scrollTo({ top: idx * ITEM_H, behavior });
  }, []);

  // Instant scroll on mount
  useEffect(() => {
    const idx = items.indexOf(selected);
    if (idx >= 0) scrollToIdx(idx, "instant" as ScrollBehavior);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Smooth scroll when selected changes from outside (e.g. CURP fill)
  useEffect(() => {
    if (userScroll.current) return;
    const idx = items.indexOf(selected);
    if (idx >= 0) scrollToIdx(idx, "smooth");
  }, [selected, items, scrollToIdx]);

  const handleScroll = useCallback(() => {
    userScroll.current = true;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      userScroll.current = false;
      const el = ref.current;
      if (!el) return;
      const idx     = Math.round(el.scrollTop / ITEM_H);
      const clamped = Math.max(0, Math.min(idx, items.length - 1));
      // Snap to exact position
      scrollToIdx(clamped, "smooth");
      if (items[clamped] !== selected) onSelect(items[clamped]);
    }, 100);
  }, [items, selected, onSelect, scrollToIdx]);

  const fmt = format ?? ((v: number) => String(v).padStart(2, "0"));

  return (
    <div className="relative flex-1">
      {/* Centre highlight */}
      <div
        className="pointer-events-none absolute inset-x-1 z-10 rounded-lg bg-slate-100 dark:bg-white/[0.07]"
        style={{ top: PAD * ITEM_H, height: ITEM_H }}
      />

      {/* Scroll container */}
      <div
        ref={ref}
        onScroll={disabled ? undefined : handleScroll}
        style={{
          height: (PAD * 2 + 1) * ITEM_H,
          overflowY: disabled ? "hidden" : "scroll",
          scrollSnapType: "y mandatory",
          scrollbarWidth: "none",
        } as React.CSSProperties}
        className="[&::-webkit-scrollbar]:hidden"
      >
        {/* Top spacer */}
        <div style={{ height: PAD * ITEM_H }} />

        {items.map((val) => (
          <div
            key={val}
            onClick={() => {
              if (disabled) return;
              const idx = items.indexOf(val);
              scrollToIdx(idx, "smooth");
              onSelect(val);
            }}
            style={{ height: ITEM_H, scrollSnapAlign: "start" }}
            className={cn(
              "flex items-center justify-center text-sm cursor-pointer select-none transition-colors",
              val === selected
                ? "font-bold text-slate-900 dark:text-slate-50 z-20 relative"
                : "font-normal text-slate-400 dark:text-slate-500"
            )}
          >
            {fmt(val)}
          </div>
        ))}

        {/* Bottom spacer */}
        <div style={{ height: PAD * ITEM_H }} />
      </div>

      {/* Top fade overlay */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20"
        style={{
          height: PAD * ITEM_H,
          background: "linear-gradient(to bottom, var(--dp-fade) 0%, transparent 100%)",
        }}
      />
      {/* Bottom fade overlay */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
        style={{
          height: PAD * ITEM_H,
          background: "linear-gradient(to top, var(--dp-fade) 0%, transparent 100%)",
        }}
      />
    </div>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────────
export interface DatePickerProps {
  value?:        string;
  defaultValue?: string;
  onChange?:     (iso: string) => void;
  name?:         string;
  id?:           string;
  required?:     boolean;
  disabled?:     boolean;
  placeholder?:  string;
  className?:    string;
  onBlur?:       () => void;
  error?:        string;
  minDate?:      string;
  maxDate?:      string;
  minYear?:      number;
}

// ── DatePicker ────────────────────────────────────────────────────────────────
export function DatePicker({
  value,
  defaultValue,
  onChange,
  name,
  id,
  required,
  disabled,
  placeholder = "Selecciona una fecha",
  className,
  onBlur,
  error,
  minDate,
  maxDate,
  minYear = 1900,
}: DatePickerProps) {
  const isControlled  = value !== undefined;
  const [internal, setInternal] = useState<string>(defaultValue ?? "");
  const currentISO    = isControlled ? (value ?? "") : internal;

  const parsed        = parseISO(currentISO);
  const today         = new Date();
  const maxParsed     = parseISO(maxDate ?? "");
  const maxYearVal    = maxParsed?.y ?? today.getFullYear();
  const minYearVal    = parseISO(minDate ?? "")?.y ?? minYear;

  // Spinner state — initialize from parsed value or sensible defaults
  const initYear  = parsed?.y ?? today.getFullYear() - 30;
  const initMonth = parsed?.m ?? today.getMonth() + 1;
  const initDay   = parsed?.d ?? 1;

  const [selYear,  setSelYear]  = useState(initYear);
  const [selMonth, setSelMonth] = useState(initMonth);
  const [selDay,   setSelDay]   = useState(initDay);

  const [open,    setOpen]    = useState(false);
  const [mounted, setMounted] = useState(false);
  const [popStyle, setPopStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setMounted(true); }, []);

  // Sync spinner state when controlled value changes externally
  useEffect(() => {
    if (!open && parsed) {
      setSelYear(parsed.y);
      setSelMonth(parsed.m);
      setSelDay(parsed.d);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Clamp day when month/year change (e.g. Feb 31 → Feb 28)
  const maxDay = diasEnMes(selYear, selMonth);
  useEffect(() => {
    if (selDay > maxDay) setSelDay(maxDay);
  }, [selMonth, selYear, selDay, maxDay]);

  const years  = range(minYearVal, maxYearVal).reverse();
  const months = range(1, 12);
  const days   = range(1, maxDay);

  // ── Open / close ────────────────────────────────────────────────────────────
  function openSpinner() {
    if (disabled) return;
    if (triggerRef.current) {
      const rect       = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const showAbove  = spaceBelow < 300;
      setPopStyle({
        position: "fixed",
        left:  rect.left,
        width: Math.max(rect.width, 280),
        zIndex: 9999,
        ...(showAbove
          ? { bottom: window.innerHeight - rect.top + 6 }
          : { top:    rect.bottom + 6 }),
      });
    }
    if (parsed) {
      setSelYear(parsed.y);
      setSelMonth(parsed.m);
      setSelDay(parsed.d);
    }
    setOpen(true);
  }

  function confirm() {
    const iso = buildISO(selDay, selMonth, selYear);
    if (!isControlled) setInternal(iso);
    onChange?.(iso);
    setOpen(false);
    onBlur?.();
  }

  function closeWithoutChange() {
    setOpen(false);
    onBlur?.();
  }

  // ── Popover ──────────────────────────────────────────────────────────────────
  const popover = open && mounted
    ? createPortal(
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0"
            style={{ zIndex: 9998 }}
            onMouseDown={closeWithoutChange}
          />

          {/* Spinner popup */}
          <div
            style={{
              ...popStyle,
              // CSS var for the fade gradient colour
              "--dp-fade": "white",
            } as React.CSSProperties}
            className="rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#1a2332] [--dp-fade:white] dark:[--dp-fade:#1a2332]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-white/5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Selecciona la fecha
              </span>
              <button
                type="button"
                onClick={confirm}
                className="rounded-lg bg-cyan-500 px-3 py-1 text-xs font-bold text-white hover:bg-cyan-600 transition-colors"
              >
                Confirmar
              </button>
            </div>

            {/* Column labels */}
            <div className="flex gap-1 px-3 pt-3 pb-1 text-center">
              <p className="flex-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Día</p>
              <p className="flex-[2] text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Mes</p>
              <p className="flex-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Año</p>
            </div>

            {/* Divider line top */}
            <div className="relative mx-3">
              <div className="absolute inset-x-0 z-30 h-px bg-slate-200 dark:bg-white/10"
                style={{ top: PAD * ITEM_H }} />
              <div className="absolute inset-x-0 z-30 h-px bg-slate-200 dark:bg-white/10"
                style={{ top: (PAD + 1) * ITEM_H }} />

              {/* Three columns */}
              <div className="flex gap-1 pb-3">
                <SpinnerColumn
                  items={days}
                  selected={selDay}
                  onSelect={setSelDay}
                  disabled={disabled}
                />
                <SpinnerColumn
                  items={months}
                  selected={selMonth}
                  onSelect={setSelMonth}
                  format={(v) => MES_LABELS[v - 1]}
                  disabled={disabled}
                />
                <SpinnerColumn
                  items={years}
                  selected={selYear}
                  onSelect={setSelYear}
                  format={(v) => String(v)}
                  disabled={disabled}
                />
              </div>
            </div>
          </div>
        </>,
        document.body,
      )
    : null;

  // ── Trigger ──────────────────────────────────────────────────────────────────
  const displayValue = parsed
    ? displayFecha(parsed.d, parsed.m, parsed.y)
    : null;

  return (
    <div className={cn("relative", className)}>
      {name && (
        <input type="hidden" name={name} value={currentISO} required={required} />
      )}

      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        onClick={openSpinner}
        className={cn(
          "flex h-10 w-full items-center justify-between rounded-lg border px-3 py-2 text-sm text-left",
          "border-slate-200 bg-white text-slate-800",
          "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200",
          "hover:border-slate-300 dark:hover:border-white/20",
          "focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30",
          "disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
          error && "border-red-400 focus:border-red-400 focus:ring-red-400/30",
          open  && "border-cyan-400 ring-1 ring-cyan-400/30",
        )}
      >
        <span className={displayValue
          ? "text-slate-800 dark:text-slate-200"
          : "text-slate-400 dark:text-slate-500"}
        >
          {displayValue ?? placeholder}
        </span>
        <span className="material-symbols-outlined text-[18px] text-slate-400 dark:text-slate-500 shrink-0 ml-2">
          edit_calendar
        </span>
      </button>

      {popover}

      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
}
