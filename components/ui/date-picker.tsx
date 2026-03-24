"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// ── Constants ─────────────────────────────────────────────────────────────────
const ITEM_H = 48;
const PAD    = 2; // items above/below (visible = PAD*2+1 = 5)

const MES_LABELS_SHORT = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
const MES_LABELS_FULL  = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

// ── Helpers ───────────────────────────────────────────────────────────────────
function diasEnMes(y: number, m: number): number { return new Date(y, m, 0).getDate(); }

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
    day: "2-digit", month: "long", year: "numeric",
  });
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

// ── SpinnerColumn ─────────────────────────────────────────────────────────────
interface ColProps {
  items:    number[];
  selected: number;
  onSelect: (val: number) => void;
  format?:  (v: number) => string;
  disabled?: boolean;
  fadeBg: string;
  label: string;
}

function SpinnerColumn({ items, selected, onSelect, format, disabled, fadeBg, label }: ColProps) {
  const ref         = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScroll  = useRef(false);

  const scrollToIdx = useCallback((idx: number, behavior: ScrollBehavior = "smooth") => {
    ref.current?.scrollTo({ top: idx * ITEM_H, behavior });
  }, []);

  // Instant scroll on mount
  useEffect(() => {
    const idx = items.indexOf(selected);
    if (idx >= 0) scrollToIdx(idx, "instant" as ScrollBehavior);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scroll when external value changes (CURP fill, etc.)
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
      scrollToIdx(clamped, "smooth");
      if (items[clamped] !== selected) onSelect(items[clamped]);
    }, 100);
  }, [items, selected, onSelect, scrollToIdx]);

  const fmt = format ?? ((v: number) => String(v).padStart(2, "0"));

  return (
    <div className="flex flex-col flex-1 min-w-0">
      {/* Column label */}
      <p className="pb-2 text-center text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
        {label}
      </p>

      <div className="relative flex-1">
        {/* Selection highlight */}
        <div
          className="pointer-events-none absolute inset-x-0 z-10 rounded-xl
            bg-gradient-to-r from-[#0A4F6F]/[0.08] to-[#1592AB]/[0.12]
            dark:from-[#1592AB]/[0.12] dark:to-[#0A4F6F]/[0.08]
            ring-1 ring-inset ring-[#0C6D8C]/20 dark:ring-[#1592AB]/20"
          style={{ top: PAD * ITEM_H, height: ITEM_H }}
        />

        {/* Scrollable drum */}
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
          <div style={{ height: PAD * ITEM_H }} />
          {items.map((val) => (
            <div
              key={val}
              onClick={() => {
                if (disabled) return;
                scrollToIdx(items.indexOf(val), "smooth");
                onSelect(val);
              }}
              style={{ height: ITEM_H, scrollSnapAlign: "start" }}
              className={cn(
                "relative z-20 flex items-center justify-center text-sm cursor-pointer select-none transition-all",
                val === selected
                  ? "font-bold text-[#0C6D8C] dark:text-[#5bc8e8]"
                  : "font-normal text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
              )}
            >
              {fmt(val)}
            </div>
          ))}
          <div style={{ height: PAD * ITEM_H }} />
        </div>

        {/* Top fade */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20"
          style={{ height: PAD * ITEM_H, background: `linear-gradient(to bottom, ${fadeBg} 0%, transparent 100%)` }}
        />
        {/* Bottom fade */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
          style={{ height: PAD * ITEM_H, background: `linear-gradient(to top, ${fadeBg} 0%, transparent 100%)` }}
        />
      </div>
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
  const isControlled = value !== undefined;
  const [internal, setInternal] = useState<string>(defaultValue ?? "");
  const currentISO   = isControlled ? (value ?? "") : internal;
  const parsed       = parseISO(currentISO);

  const today      = new Date();
  const maxParsed  = parseISO(maxDate ?? "");
  const maxYearVal = maxParsed?.y ?? today.getFullYear();
  const minYearVal = parseISO(minDate ?? "")?.y ?? minYear;

  const initYear  = parsed?.y ?? today.getFullYear() - 25;
  const initMonth = parsed?.m ?? today.getMonth() + 1;
  const initDay   = parsed?.d ?? 1;

  const [selYear,  setSelYear]  = useState(initYear);
  const [selMonth, setSelMonth] = useState(initMonth);
  const [selDay,   setSelDay]   = useState(initDay);
  const [open,     setOpen]     = useState(false);
  const [mounted,  setMounted]  = useState(false);
  const [popStyle, setPopStyle] = useState<React.CSSProperties>({});
  const [isMobile, setIsMobile] = useState(false);
  const [isDark,   setIsDark]   = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setMounted(true); }, []);

  // Track dark mode for fade gradient colour
  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains("dark"));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  // Sync spinner when controlled value changes externally
  useEffect(() => {
    if (!open && parsed) {
      setSelYear(parsed.y);
      setSelMonth(parsed.m);
      setSelDay(parsed.d);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Clamp day when month/year changes
  const maxDay = diasEnMes(selYear, selMonth);
  useEffect(() => {
    if (selDay > maxDay) setSelDay(maxDay);
  }, [selMonth, selYear, selDay, maxDay]);

  const years  = range(minYearVal, maxYearVal).reverse();
  const months = range(1, 12);
  const days   = range(1, maxDay);

  // Popup fade bg colour depending on theme
  const fadeBg = isDark ? "#131c2e" : "#ffffff";

  // ── Open / close ─────────────────────────────────────────────────────────────
  function openSpinner() {
    if (disabled) return;

    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);

    if (mobile) {
      setPopStyle({
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        width: "100%",
        zIndex: 9999,
      });
    } else if (triggerRef.current) {
      const rect       = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const showAbove  = spaceBelow < 380;
      const popW       = Math.max(rect.width, 320);
      setPopStyle({
        position: "fixed",
        left:  Math.min(rect.left, window.innerWidth - popW - 8),
        width: popW,
        zIndex: 9999,
        ...(showAbove
          ? { bottom: window.innerHeight - rect.top + 6 }
          : { top:    rect.bottom + 6 }),
      });
    }

    if (parsed) { setSelYear(parsed.y); setSelMonth(parsed.m); setSelDay(parsed.d); }
    setOpen(true);
  }

  function confirm() {
    const iso = buildISO(selDay, selMonth, selYear);
    if (!isControlled) setInternal(iso);
    onChange?.(iso);
    setOpen(false);
    onBlur?.();
  }

  function close() { setOpen(false); onBlur?.(); }

  // ── Live preview label ────────────────────────────────────────────────────────
  const previewLabel = displayFecha(selDay, selMonth, selYear);

  // ── Popover ──────────────────────────────────────────────────────────────────
  const popover = open && mounted ? createPortal(
    <>
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 transition-opacity",
          isMobile
            ? "bg-black/50 backdrop-blur-sm"
            : "bg-transparent"
        )}
        style={{ zIndex: 9998 }}
        onMouseDown={close}
      />

      {/* Popup card */}
      <div
        style={popStyle}
        className={cn(
          "overflow-hidden bg-white dark:bg-[#131c2e]",
          "border border-slate-200 dark:border-white/[0.08]",
          isMobile
            ? "rounded-t-2xl shadow-[0_-8px_40px_rgba(0,0,0,0.2)] dark:shadow-[0_-8px_40px_rgba(0,0,0,0.6)]"
            : "rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Accent bar */}
        <div className="h-1 bg-gradient-to-r from-[#0A4F6F] via-[#0C6D8C] to-[#1592AB]" />

        {/* Mobile drag handle */}
        {isMobile && (
          <div className="flex justify-center pt-3 pb-1">
            <div className="h-1 w-10 rounded-full bg-slate-200 dark:bg-white/10" />
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl
              bg-gradient-to-br from-[#0A4F6F]/10 to-[#1592AB]/20
              dark:from-[#1592AB]/20 dark:to-[#0A4F6F]/10
              ring-1 ring-[#0C6D8C]/20 dark:ring-[#1592AB]/20"
            >
              <span className="material-symbols-outlined text-[18px] text-[#0C6D8C] dark:text-[#5bc8e8]">
                edit_calendar
              </span>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
                Seleccionar fecha
              </p>
              <p className="text-[11px] text-[#0C6D8C] dark:text-[#5bc8e8] font-medium">
                {previewLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="flex h-8 w-8 items-center justify-center rounded-lg
              text-slate-400 hover:bg-slate-100 hover:text-slate-600
              dark:hover:bg-white/[0.08] dark:hover:text-white transition-colors"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Spinners area */}
        <div className="relative px-4 pb-2">
          {/* Divider lines flanking the selected row */}
          <div className="absolute inset-x-4 z-30 h-px bg-slate-100 dark:bg-white/[0.06]"
            style={{ top: PAD * ITEM_H + 40 }} />
          <div className="absolute inset-x-4 z-30 h-px bg-slate-100 dark:bg-white/[0.06]"
            style={{ top: (PAD + 1) * ITEM_H + 40 }} />

          <div className="flex gap-2 pt-2">
            <SpinnerColumn
              items={days}
              selected={selDay}
              onSelect={setSelDay}
              disabled={disabled}
              fadeBg={fadeBg}
              label="Día"
            />
            <SpinnerColumn
              items={months}
              selected={selMonth}
              onSelect={setSelMonth}
              format={(v) => MES_LABELS_SHORT[v - 1]}
              disabled={disabled}
              fadeBg={fadeBg}
              label="Mes"
            />
            <SpinnerColumn
              items={years}
              selected={selYear}
              onSelect={setSelYear}
              format={String}
              disabled={disabled}
              fadeBg={fadeBg}
              label="Año"
            />
          </div>
        </div>

        {/* Footer */}
        <div className={cn(
          "border-t border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] px-4 py-3",
          isMobile && "pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
        )}>
          <button
            type="button"
            onClick={confirm}
            className="w-full rounded-xl py-2.5 text-sm font-semibold text-white transition-all
              bg-gradient-to-r from-[#0A4F6F] via-[#0C6D8C] to-[#1592AB]
              hover:from-[#083d56] hover:via-[#0a5a75] hover:to-[#127a92]
              shadow-sm shadow-[#0C6D8C]/20 active:scale-[0.98]"
          >
            Confirmar fecha
          </button>
        </div>
      </div>
    </>,
    document.body,
  ) : null;

  // ── Trigger button ────────────────────────────────────────────────────────────
  return (
    <div className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={currentISO} required={required} />}

      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        onClick={openSpinner}
        className={cn(
          "flex h-10 w-full items-center justify-between rounded-lg border px-3 py-2 text-sm text-left transition-colors",
          "bg-white dark:bg-[var(--panel-bg)]",
          "hover:border-slate-300 dark:hover:border-white/20",
          "focus:outline-none",
          disabled
            ? "cursor-not-allowed bg-slate-50 dark:bg-white/[0.03] opacity-75"
            : "",
          error
            ? "border-red-400 focus:border-red-400 focus:ring-1 focus:ring-red-400/30"
            : open
            ? "border-[#0C6D8C] ring-1 ring-[#0C6D8C]/30 dark:border-[#1592AB] dark:ring-[#1592AB]/20"
            : parsed
            ? "border-[#0C6D8C]/40 dark:border-[#1592AB]/30"
            : "border-slate-200 dark:border-white/10",
        )}
      >
        <span className={parsed
          ? "text-slate-800 dark:text-slate-200"
          : "text-slate-400 dark:text-slate-500"}
        >
          {parsed
            ? new Date(parsed.y, parsed.m - 1, parsed.d).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })
            : placeholder}
        </span>
        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          {parsed && (
            <span className="text-[10px] font-semibold text-[#0C6D8C] dark:text-[#5bc8e8]">
              {MES_LABELS_SHORT[parsed.m - 1]} {parsed.y}
            </span>
          )}
          <span className={cn(
            "material-symbols-outlined text-[18px] transition-colors",
            disabled
              ? "text-slate-400 dark:text-slate-500"
              : parsed
              ? "text-[#0C6D8C] dark:text-[#5bc8e8]"
              : "text-slate-400 dark:text-slate-500"
          )}>
            {disabled ? "lock" : "edit_calendar"}
          </span>
        </div>
      </button>

      {popover}

      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
}
