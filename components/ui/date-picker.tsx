"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// ─── Constants ─────────────────────────────────────────────────────────────────

const DIAS_SEMANA = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"];
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

// ─── Helpers ───────────────────────────────────────────────────────────────────

function parseISO(iso: string): Date | null {
  if (!iso) return null;
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function displayDate(d: Date): string {
  return d.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ─── Props ─────────────────────────────────────────────────────────────────────

export interface DatePickerProps {
  /** ISO YYYY-MM-DD — controlled mode */
  value?: string;
  /** ISO YYYY-MM-DD — uncontrolled initial value */
  defaultValue?: string;
  /** Called with ISO string when a date is selected */
  onChange?: (iso: string) => void;
  /** Adds a hidden <input> for native form submissions */
  name?: string;
  /** Applied to the visible trigger button (for <label htmlFor>) */
  id?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  /** Called when calendar closes (blur equivalent) */
  onBlur?: () => void;
  error?: string;
}

// ─── Component ─────────────────────────────────────────────────────────────────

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
}: DatePickerProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(defaultValue ?? "");
  const currentISO = isControlled ? (value ?? "") : internalValue;

  const parsed = parseISO(currentISO);
  const today = new Date();

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  const [viewYear, setViewYear] = useState(
    parsed?.getFullYear() ?? today.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    parsed?.getMonth() ?? today.getMonth()
  );
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Mount guard for SSR-safe portal
  useEffect(() => { setMounted(true); }, []);

  function openCalendar() {
    if (disabled) return;
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const showAbove = spaceBelow < 340;
      setPopoverStyle({
        position: "fixed",
        left: rect.left,
        width: Math.max(rect.width, 288),
        zIndex: 9999,
        ...(showAbove
          ? { bottom: window.innerHeight - rect.top + 6 }
          : { top: rect.bottom + 6 }),
      });
    }
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
    setOpen(true);
  }

  function closeCalendar() {
    setOpen(false);
    onBlur?.();
  }

  // ── Calendar data ──────────────────────────────────────────────────────────
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sunday

  function handleSelect(day: number) {
    const date = new Date(viewYear, viewMonth, day);
    const iso = toISO(date);
    if (!isControlled) setInternalValue(iso);
    onChange?.(iso);
    closeCalendar();
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  }

  const isToday = (day: number) =>
    day === today.getDate() &&
    viewMonth === today.getMonth() &&
    viewYear === today.getFullYear();

  const isSelected = (day: number) =>
    parsed !== null &&
    day === parsed.getDate() &&
    viewMonth === parsed.getMonth() &&
    viewYear === parsed.getFullYear();

  // ── Popover (rendered via portal to escape overflow:hidden) ───────────────
  const popoverContent = open && mounted
    ? createPortal(
        <>
          {/* Invisible overlay to catch outside clicks */}
          <div
            className="fixed inset-0"
            style={{ zIndex: 9998 }}
            onMouseDown={closeCalendar}
          />
          {/* Calendar card */}
          <div
            style={popoverStyle}
            className="rounded-xl border shadow-2xl border-slate-200 bg-white dark:border-white/10 dark:bg-[#1a2332]"
          >
            {/* Month/year header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/5">
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={prevMonth}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_left</span>
              </button>
              <span className="text-sm font-semibold text-slate-800 dark:text-white capitalize">
                {MESES[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={nextMonth}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_right</span>
              </button>
            </div>

            {/* Day-of-week headers */}
            <div className="grid grid-cols-7 px-3 pt-3 pb-1">
              {DIAS_SEMANA.map((d) => (
                <div
                  key={d}
                  className="text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 py-1"
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 px-3 pb-3 gap-y-0.5">
              {Array.from({ length: firstDay }, (_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const selected = isSelected(day);
                const todayDay = isToday(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => handleSelect(day)}
                    className={cn(
                      "relative h-8 w-full rounded-lg text-sm font-medium transition-colors",
                      selected
                        ? "bg-cyan-500 text-white hover:bg-cyan-600"
                        : todayDay
                        ? "text-cyan-500 dark:text-cyan-400 hover:bg-slate-100 dark:hover:bg-white/5"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5",
                    )}
                  >
                    {day}
                    {todayDay && !selected && (
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-cyan-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>,
        document.body
      )
    : null;

  return (
    <div className={cn("relative", className)}>
      {/* Hidden input for form submissions */}
      {name && (
        <input type="hidden" name={name} value={currentISO} required={required} />
      )}

      {/* Trigger button */}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        onClick={openCalendar}
        className={cn(
          "flex h-10 w-full items-center justify-between rounded-lg border px-3 py-2 text-sm text-left",
          "border-slate-200 bg-white text-slate-800",
          "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200",
          "hover:border-slate-300 dark:hover:border-white/20",
          "focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30",
          "disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
          error && "border-red-400 focus:border-red-400 focus:ring-red-400/30",
          open && "border-cyan-400 ring-1 ring-cyan-400/30",
        )}
      >
        <span className={parsed
          ? "text-slate-800 dark:text-slate-200"
          : "text-slate-400 dark:text-slate-500"}
        >
          {parsed ? displayDate(parsed) : placeholder}
        </span>
        <span className="material-symbols-outlined text-[18px] text-slate-400 dark:text-slate-500 shrink-0 ml-2">
          calendar_month
        </span>
      </button>

      {popoverContent}

      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
}
