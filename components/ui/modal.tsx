import { cn } from "@/lib/utils";

// ─── ModalBackdrop ─────────────────────────────────────────────────────────────

export function ModalBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 backdrop-blur-md px-3 py-4 sm:px-4 sm:py-8">
      {children}
    </div>
  );
}

// ─── ModalPanel ────────────────────────────────────────────────────────────────

const panelSizes = {
  md:    "max-w-2xl",
  xl:    "max-w-3xl",
  "2xl": "max-w-5xl",
} as const;

interface ModalPanelProps {
  children: React.ReactNode;
  size?: keyof typeof panelSizes;
  className?: string;
}

export function ModalPanel({ children, size = "xl", className }: ModalPanelProps) {
  return (
    <div
      className={cn(
        "w-full rounded-2xl bg-white dark:bg-[#131c2e] overflow-hidden",
        "border border-slate-200 dark:border-white/[0.08]",
        "shadow-[0_25px_60px_rgba(0,0,0,0.2)] dark:shadow-[0_25px_60px_rgba(0,0,0,0.5)]",
        panelSizes[size],
        className
      )}
    >
      {children}
    </div>
  );
}

// ─── ModalAccentBar ────────────────────────────────────────────────────────────

const accentVariants = {
  primary: "bg-gradient-to-r from-[#0A4F6F] via-[#0C6D8C] to-[#1592AB]",
  amber:   "bg-gradient-to-r from-amber-500 via-amber-400 to-orange-400",
} as const;

interface ModalAccentBarProps {
  variant?: keyof typeof accentVariants;
}

export function ModalAccentBar({ variant = "primary" }: ModalAccentBarProps) {
  return (
    <div className={cn("h-1", accentVariants[variant])} />
  );
}

// ─── ModalHeader ───────────────────────────────────────────────────────────────

const iconWrapperVariants = {
  primary: "bg-gradient-to-br from-[#0A4F6F]/10 to-[#1592AB]/20 dark:from-[#1592AB]/20 dark:to-[#0A4F6F]/10 ring-1 ring-[#0C6D8C]/20 dark:ring-[#1592AB]/20",
  amber:   "bg-amber-500/10 dark:bg-amber-500/10 ring-1 ring-amber-400/25 dark:ring-amber-500/20",
} as const;

const iconColorVariants = {
  primary: "text-[#0C6D8C] dark:text-[var(--color-neon-cyan)]",
  amber:   "text-amber-600 dark:text-amber-400",
} as const;

interface ModalHeaderProps {
  icon: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  disabled?: boolean;
  variant?: "primary" | "amber";
}

export function ModalHeader({
  icon,
  title,
  subtitle,
  onClose,
  disabled,
  variant = "primary",
}: ModalHeaderProps) {
  return (
    <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 dark:border-white/[0.06]">
      <div className="flex items-center gap-3.5">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
            iconWrapperVariants[variant]
          )}
        >
          <span className={cn("material-symbols-outlined text-[20px]", iconColorVariants[variant])}>
            {icon}
          </span>
        </div>
        <div>
          <h2 className="text-[15px] font-semibold leading-tight text-slate-900 dark:text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        disabled={disabled}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/[0.08] dark:hover:text-white transition-colors disabled:opacity-40"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

// ─── ModalFooter ───────────────────────────────────────────────────────────────

interface ModalFooterProps {
  children: React.ReactNode;
  /** When true, uses negative margin to stretch to panel edges (for forms) */
  attached?: boolean;
}

export function ModalFooter({ children, attached }: ModalFooterProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 border-t border-slate-100 dark:border-white/[0.06]",
        attached
          ? "-mx-4 sm:-mx-6 -mb-4 sm:-mb-5 mt-4 sm:mt-5 rounded-b-2xl bg-slate-50/70 dark:bg-white/[0.02] px-4 sm:px-6 py-3 sm:py-4 justify-end flex-wrap gap-2"
          : "pt-4"
      )}
    >
      {!attached && <div className="flex-1" />}
      {children}
    </div>
  );
}
