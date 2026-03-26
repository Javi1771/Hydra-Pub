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
  const elRef      = useRef<HTMLDivElement>(null);
  const bounceRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Last value committed by settle() or wheel — guards useEffect([selected]) re-snap
  const settledVal = useRef(selected);
  // Target index for wheel accumulation (so rapid wheel ticks stack correctly)
  const targetIdx  = useRef(Math.max(0, items.indexOf(selected)));
  // Stable prop refs so listeners registered once always see fresh values
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const [visualIdx, setVisualIdx] = useState(() => Math.max(0, items.indexOf(selected)));

  const itemsRef    = useRef(items);
  const selectedRef = useRef(selected);
  const onSelectRef = useRef(onSelect);
  itemsRef.current    = items;
  selectedRef.current = selected;
  onSelectRef.current = onSelect;

  // ── Mount: instant scroll, no animation ───────────────────────────────────
  useEffect(() => {
    const i = Math.max(0, itemsRef.current.indexOf(selectedRef.current));
    targetIdx.current = i;
    setVisualIdx(i);
    elRef.current?.scrollTo({ top: i * ITEM_H, behavior: "instant" as ScrollBehavior });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── External value change (CURP auto-fill, day clamping, etc.) ────────────
  useEffect(() => {
    const i = items.indexOf(selected);
    if (i < 0) return;
    if (selected === settledVal.current) return; // originated from our own settle/wheel
    targetIdx.current = i;
    setVisualIdx(i);
    const el = elRef.current;
    if (el && Math.abs(el.scrollTop - i * ITEM_H) > 1) {
      el.scrollTo({ top: i * ITEM_H, behavior: "smooth" });
    }
  }, [selected, items]);

  // ── settle(): snap to nearest item after touch scroll stops ───────────────
  const settle = useCallback(() => {
    if (bounceRef.current) { clearTimeout(bounceRef.current); bounceRef.current = null; }
    const el = elRef.current;
    if (!el) return;
    const its     = itemsRef.current;
    const raw     = Math.round(el.scrollTop / ITEM_H);
    const clamped = Math.max(0, Math.min(raw, its.length - 1));
    targetIdx.current = clamped;
    setVisualIdx(clamped);
    // JS snap — no CSS scrollSnapType, full control here
    const targetTop = clamped * ITEM_H;
    if (Math.abs(el.scrollTop - targetTop) > 0.5) {
      el.scrollTo({ top: targetTop, behavior: "smooth" });
    }
    if (its[clamped] !== selectedRef.current) {
      settledVal.current = its[clamped];
      onSelectRef.current(its[clamped]);
    }
  }, []);

  // ── Register listeners once ────────────────────────────────────────────────
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    // Mouse / trackpad wheel: one item per tick, bypasses CSS snap entirely
    const onWheel = (e: WheelEvent) => {
      if (disabledRef.current) return;
      e.preventDefault();
      const delta  = Math.sign(e.deltaY);
      const newIdx = Math.max(0, Math.min(targetIdx.current + delta, itemsRef.current.length - 1));
      targetIdx.current = newIdx;
      setVisualIdx(newIdx);
      el.scrollTo({ top: newIdx * ITEM_H, behavior: "smooth" });
      const val = itemsRef.current[newIdx];
      if (val !== selectedRef.current) {
        settledVal.current = val;
        onSelectRef.current(val);
      }
    };

    // Touch scroll: keep visualIdx live; settle on stop
    const onScroll = () => {
      const raw = Math.round(el.scrollTop / ITEM_H);
      setVisualIdx(Math.max(0, Math.min(raw, itemsRef.current.length - 1)));
      if (bounceRef.current) clearTimeout(bounceRef.current);
      bounceRef.current = setTimeout(settle, 220); // fallback for no-scrollend browsers
    };

    el.addEventListener("wheel",     onWheel,  { passive: false });
    el.addEventListener("scroll",    onScroll, { passive: true });
    el.addEventListener("scrollend", settle);
    return () => {
      el.removeEventListener("wheel",     onWheel);
      el.removeEventListener("scroll",    onScroll);
      el.removeEventListener("scrollend", settle);
    };
  }, [settle]);

  const fmt = format ?? ((v: number) => String(v).padStart(2, "0"));

  return (
    <div className={cn("relative", flex)}>
      {/* Centre highlight */}
      <div
        className="pointer-events-none absolute inset-x-0.5 z-10 rounded-xl
          bg-slate-100 dark:bg-white/[0.055]"
        style={{ top: PAD * ITEM_H, height: ITEM_H }}
      />

      {/* Drum scroll */}
      <div
        ref={elRef}
        style={{
          height: (PAD * 2 + 1) * ITEM_H,
          overflowY: disabled ? "hidden" : "scroll",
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
                  settledVal.current = val; // treat click like a settle
                  elRef.current?.scrollTo({ top: i * ITEM_H, behavior: "smooth" });
                  onSelect(val);
                }
              }}
              style={{ height: ITEM_H }}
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
