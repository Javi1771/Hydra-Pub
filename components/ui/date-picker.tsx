"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// ── Constants ─────────────────────────────────────────────────────────────────
const ITEM_H = 44;
const PAD    = 2; // items above/below selected → visible = PAD*2+1 = 5

const MES_SHORT = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

// ── Helpers ───────────────────────────────────────────────────────────────────
function diasEnMes(y: number, m: number) { return new Date(y, m, 0).getDate(); }

function parseISO(iso: string): { d: number; m: number; y: number } | null {
  if (!iso || iso.length < 10) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d || isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return { d, m, y };
}

function buildISO(d: number, m: number, y: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

// ── SpinnerColumn ─────────────────────────────────────────────────────────────
interface ColProps {
  items:     number[];
  selected:  number;
  onSelect:  (v: number) => void;
  format?:   (v: number) => string;
  disabled?: boolean;
  fadeBg:    string;
  flex?:     string;
}

function SpinnerColumn({ items, selected, onSelect, format, disabled, fadeBg, flex = "flex-1" }: ColProps) {
  const ref        = useRef<HTMLDivElement>(null);
  const bounce     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScroll = useRef(false);
  // Tracks programmatic scrollTo so we ignore the scroll events it generates
  const snapping   = useRef(false);

  // Live visual index — updates during scroll without waiting for onSelect to propagate
  const [visualIdx, setVisualIdx] = useState(() => Math.max(0, items.indexOf(selected)));

  const snapTo = useCallback((idx: number, behavior: ScrollBehavior = "smooth") => {
    const el = ref.current;
    if (!el) return;
    if (behavior === "smooth") snapping.current = true;
    el.scrollTo({ top: idx * ITEM_H, behavior });
    if (behavior === "instant") snapping.current = false;
  }, []);

  // Instant scroll on mount
  useEffect(() => {
    const i = items.indexOf(selected);
    const idx = i >= 0 ? i : 0;
    setVisualIdx(idx);
    snapTo(idx, "instant" as ScrollBehavior);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // External value change (CURP auto-fill etc.)
  useEffect(() => {
    if (userScroll.current) return;
    const i = items.indexOf(selected);
    if (i < 0) return;
    const el = ref.current;
    // Already at the right position — skip snapTo to avoid setting snapping=true
    if (el && Math.abs(el.scrollTop - i * ITEM_H) <= 1) return;
    setVisualIdx(i);
    snapTo(i, "smooth");
  }, [selected, items, snapTo]);

  // Settle: snap to nearest item and notify parent — used by scrollend AND debounce fallback
  const settle = useCallback(() => {
    if (bounce.current) { clearTimeout(bounce.current); bounce.current = null; }
    userScroll.current = false;
    snapping.current   = false;
    const el = ref.current;
    if (!el) return;
    const raw     = Math.round(el.scrollTop / ITEM_H);
    const clamped = Math.max(0, Math.min(raw, items.length - 1));
    setVisualIdx(clamped);
    if (Math.abs(el.scrollTop - clamped * ITEM_H) > 1) {
      snapping.current = true;
      el.scrollTo({ top: clamped * ITEM_H, behavior: "smooth" });
    }
    if (items[clamped] !== selected) onSelect(items[clamped]);
  }, [items, selected, onSelect]);

  // scrollend fires once inertia/momentum fully stops — primary settle trigger
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener("scrollend", settle);
    return () => el.removeEventListener("scrollend", settle);
  }, [settle]);

  // Cancel in-progress programmatic snap the moment the user interacts
  const cancelSnap = useCallback(() => { snapping.current = false; }, []);

  const handleScroll = useCallback(() => {
    // Ignore scroll events caused by our own snapTo calls
    if (snapping.current) return;
    userScroll.current = true;

    // Update visual index in real-time so text sizes animate during scroll
    const el = ref.current;
    if (el) {
      const raw = Math.round(el.scrollTop / ITEM_H);
      setVisualIdx(Math.max(0, Math.min(raw, items.length - 1)));
    }

    // Debounce fallback for browsers without scrollend support (220ms > typical momentum)
    if (bounce.current) clearTimeout(bounce.current);
    bounce.current = setTimeout(() => {
      if (userScroll.current) settle();
    }, 220);
  }, [items.length, settle]);

  const fmt = format ?? ((v: number) => String(v).padStart(2, "0"));

  return (
    <div className={cn("relative", flex)}>
      {/* Centre highlight — whisper-light gray, no borders */}
      <div
        className="pointer-events-none absolute inset-x-0.5 z-10 rounded-xl
          bg-slate-100 dark:bg-white/[0.055]"
        style={{ top: PAD * ITEM_H, height: ITEM_H }}
      />

      {/* Drum scroll */}
      <div
        ref={ref}
        onScroll={disabled ? undefined : handleScroll}
        onPointerDown={disabled ? undefined : cancelSnap}
        onWheel={disabled ? undefined : cancelSnap}
        style={{
          height: (PAD * 2 + 1) * ITEM_H,
          overflowY: disabled ? "hidden" : "scroll",
          scrollSnapType: "y mandatory",
          scrollbarWidth: "none",
        } as React.CSSProperties}
        className="[&::-webkit-scrollbar]:hidden"
      >
        <div style={{ height: PAD * ITEM_H }} />
        {items.map((val, i) => {
          const dist = Math.abs(i - visualIdx);
          return (
            <div
              key={val}
              onClick={() => {
                if (!disabled) {
                  setVisualIdx(i);
                  snapTo(i, "smooth");
                  onSelect(val);
                }
              }}
              style={{ height: ITEM_H, scrollSnapAlign: "start" }}
              className={cn(
                "relative z-20 flex items-center justify-center select-none cursor-pointer transition-all duration-150",
                dist === 0
                  ? "text-[16px] font-semibold text-slate-900 dark:text-white"
                  : dist === 1
                  ? "text-[13px] font-normal text-slate-400 dark:text-slate-500"
                  : "text-[11px] font-light text-slate-300 dark:text-slate-700"
              )}
            >
              {fmt(val)}
            </div>
          );
        })}
        <div style={{ height: PAD * ITEM_H }} />
      </div>

      {/* Top / bottom fades */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20"
        style={{ height: PAD * ITEM_H, background: `linear-gradient(to bottom, ${fadeBg} 25%, transparent 100%)` }} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
        style={{ height: PAD * ITEM_H, background: `linear-gradient(to top, ${fadeBg} 25%, transparent 100%)` }} />
    </div>
  );
}

// ── DatePicker props ──────────────────────────────────────────────────────────
export interface DatePickerProps {
  value?:        string;
  defaultValue?: string;
  onChange?:     (iso: string) => void;
  name?:         string;
  id?:           string;
  required?:     boolean;
  disabled?:     boolean;
  placeholder?:  string;
  label?:        string;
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
  label = "Seleccionar fecha",
  className,
  onBlur,
  error,
  minDate,
  maxDate,
  minYear = 1900,
}: DatePickerProps) {
  const isControlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue ?? "");
  const currentISO = isControlled ? (value ?? "") : internal;
  const parsed     = parseISO(currentISO);

  const today      = new Date();
  const maxYearVal = parseISO(maxDate ?? "")?.y ?? today.getFullYear();
  const minYearVal = parseISO(minDate ?? "")?.y ?? minYear;

  const [selYear,  setSelYear]  = useState(parsed?.y  ?? today.getFullYear() - 25);
  const [selMonth, setSelMonth] = useState(parsed?.m  ?? today.getMonth() + 1);
  const [selDay,   setSelDay]   = useState(parsed?.d  ?? 1);
  const [open,     setOpen]     = useState(false);
  const [mounted,  setMounted]  = useState(false);
  const [popStyle, setPopStyle] = useState<React.CSSProperties>({});
  const [isMobile, setIsMobile] = useState(false);
  const [isDark,   setIsDark]   = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.classList.contains("dark"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  // Sync spinners when controlled value changes externally (CURP, etc.)
  useEffect(() => {
    if (!open && parsed) {
      setSelYear(parsed.y); setSelMonth(parsed.m); setSelDay(parsed.d);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const maxDay = diasEnMes(selYear, selMonth);
  useEffect(() => { if (selDay > maxDay) setSelDay(maxDay); }, [selMonth, selYear, selDay, maxDay]);

  const years  = range(minYearVal, maxYearVal).reverse();
  const months = range(1, 12);
  const days   = range(1, maxDay);
  const fadeBg = isDark ? "#131c2e" : "#ffffff";

  // ── Open ──────────────────────────────────────────────────────────────────
  function openPicker() {
    if (disabled) return;
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    if (mobile) {
      setPopStyle({ position: "fixed", left: 0, right: 0, bottom: 0, width: "100%", zIndex: 9999 });
    } else if (triggerRef.current) {
      const rect    = triggerRef.current.getBoundingClientRect();
      const popW    = Math.max(rect.width, 272);
      const above   = window.innerHeight - rect.bottom < 360;
      setPopStyle({
        position: "fixed",
        width: popW,
        left: Math.min(rect.left, window.innerWidth - popW - 8),
        zIndex: 9999,
        ...(above ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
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

  // ── Popover ────────────────────────────────────────────────────────────────
  const popup = open && mounted ? createPortal(
    <>
      {/* Backdrop */}
      <div
        className={cn("fixed inset-0 transition-opacity", isMobile ? "bg-black/40 backdrop-blur-[2px]" : "")}
        style={{ zIndex: 9998 }}
        onMouseDown={close}
      />

      {/* Card */}
      <div
        style={popStyle}
        className={cn(
          "overflow-hidden bg-white dark:bg-[#131c2e]",
          "border border-slate-200/70 dark:border-white/[0.06]",
          isMobile
            ? "rounded-t-[28px] shadow-[0_-2px_24px_rgba(0,0,0,0.10),0_-8px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_-4px_40px_rgba(0,0,0,0.55)]"
            : "rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.08),0_16px_48px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_40px_rgba(0,0,0,0.5)]"
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Brand accent line */}
        <div className="h-[3px] bg-gradient-to-r from-[#0A4F6F] via-[#0C6D8C] to-[#1592AB]" />

        {/* Drag handle — mobile only */}
        {isMobile && (
          <div className="flex justify-center pt-3 pb-0">
            <div className="h-[4px] w-8 rounded-full bg-slate-200 dark:bg-white/[0.12]" />
          </div>
        )}

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between px-5 pt-4 pb-3">
          <div className="leading-none">
            {/* Eyebrow */}
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500 mb-1.5">
              {label}
            </p>
            {/* Live big date preview */}
            <p className="text-[22px] font-semibold tracking-tight leading-none text-slate-900 dark:text-white">
              {String(selDay).padStart(2, "0")}{" "}
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                {MES_SHORT[selMonth - 1]}
              </span>{" "}
              <span className="text-[#0C6D8C] dark:text-[#5bc8e8]">{selYear}</span>
            </p>
          </div>

          {/* Close */}
          <button
            type="button"
            onClick={close}
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full
              text-slate-400 hover:bg-slate-100 hover:text-slate-600
              dark:hover:bg-white/[0.07] dark:hover:text-slate-300 transition-colors"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Hairline under header */}
        <div className="mx-5 h-px bg-slate-100 dark:bg-white/[0.05]" />

        {/* ── Column labels ──────────────────────────────────────────────── */}
        <div className="flex items-center px-5 pt-3 pb-0 gap-1">
          <p className="flex-1 text-center text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400/60 dark:text-slate-600">DÍA</p>
          <p className="flex-[1.4] text-center text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400/60 dark:text-slate-600">MES</p>
          <p className="flex-1 text-center text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400/60 dark:text-slate-600">AÑO</p>
        </div>

        {/* ── Spinners ───────────────────────────────────────────────────── */}
        <div className="flex gap-1 px-4 pb-1">
          <SpinnerColumn items={days}   selected={selDay}   onSelect={setSelDay}   disabled={disabled} fadeBg={fadeBg} flex="flex-1"   />
          <SpinnerColumn items={months} selected={selMonth} onSelect={setSelMonth} format={(v) => MES_SHORT[v - 1]} disabled={disabled} fadeBg={fadeBg} flex="flex-[1.4]" />
          <SpinnerColumn items={years}  selected={selYear}  onSelect={setSelYear}  format={String} disabled={disabled} fadeBg={fadeBg} flex="flex-1"   />
        </div>

        {/* ── Footer ─────────────────────────────────────────────────────── */}
        <div className={cn(
          "px-4 pb-4 pt-1",
          isMobile && "pb-[max(1rem,env(safe-area-inset-bottom))]"
        )}>
          <button
            type="button"
            onClick={confirm}
            className="w-full rounded-xl py-[11px] text-[13.5px] font-semibold text-white tracking-wide
              bg-gradient-to-r from-[#0A4F6F] via-[#0C6D8C] to-[#1592AB]
              hover:opacity-[0.88] active:scale-[0.985] transition-all
              shadow-[0_2px_12px_rgba(12,109,140,0.25)]"
          >
            Confirmar
          </button>
        </div>
      </div>
    </>,
    document.body,
  ) : null;

  // ── Trigger ────────────────────────────────────────────────────────────────
  return (
    <div className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={currentISO} required={required} />}

      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        onClick={openPicker}
        className={cn(
          "group flex h-10 w-full items-center gap-2 rounded-lg border px-3 text-sm text-left transition-all",
          "bg-white dark:bg-[var(--panel-bg)]",
          "focus:outline-none",
          disabled
            ? "cursor-not-allowed opacity-60 bg-slate-50 dark:bg-white/[0.02]"
            : "hover:border-slate-300 dark:hover:border-white/[0.18]",
          error
            ? "border-red-400 dark:border-red-500"
            : open
            ? "border-[#0C6D8C]/70 ring-2 ring-[#0C6D8C]/10 dark:border-[#1592AB]/60 dark:ring-[#1592AB]/10"
            : parsed
            ? "border-[#0C6D8C]/25 dark:border-[#1592AB]/20"
            : "border-slate-200 dark:border-white/[0.09]",
        )}
      >
        {/* Formatted date or placeholder */}
        <span className={cn(
          "flex-1 truncate font-[450]",
          parsed
            ? "text-slate-800 dark:text-slate-200"
            : "font-normal text-slate-400 dark:text-slate-500"
        )}>
          {parsed
            ? `${String(parsed.d).padStart(2, "0")} ${MES_SHORT[parsed.m - 1]} ${parsed.y}`
            : placeholder}
        </span>

        {/* Right icon */}
        <span className={cn(
          "material-symbols-outlined shrink-0 text-[17px] transition-colors",
          disabled
            ? "text-slate-400 dark:text-slate-600"
            : parsed
            ? "text-[#0C6D8C] dark:text-[#5bc8e8]"
            : open
            ? "text-[#0C6D8C] dark:text-[#5bc8e8]"
            : "text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-400"
        )}>
          {disabled ? "lock" : "edit_calendar"}
        </span>
      </button>

      {popup}

      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
