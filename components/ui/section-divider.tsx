// ─── SectionDivider ────────────────────────────────────────────────────────────
// Horizontal rule with an icon chip and label — used inside modal forms.

interface SectionDividerProps {
  /** Material Symbols icon name */
  icon: string;
  label: string;
  description?: string;
}

export function SectionDivider({ icon, label, description }: SectionDividerProps) {
  return (
    <div className="flex items-center gap-2.5 pt-1">
      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-white/[0.08]">
        <span className="material-symbols-outlined text-[13px] text-slate-500 dark:text-slate-400">
          {icon}
        </span>
      </div>
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
          {label}
        </span>
        {description && (
          <span className="ml-2 text-[11px] text-slate-400">{description}</span>
        )}
      </div>
      <div className="flex-1 h-px bg-slate-100 dark:bg-white/[0.06]" />
    </div>
  );
}
