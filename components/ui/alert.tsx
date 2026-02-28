import { cn } from "@/lib/utils";

// ─── Alert ─────────────────────────────────────────────────────────────────────

const variantStyles = {
  error: {
    wrapper: "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800/30",
    text:    "text-red-600 dark:text-red-400",
    icon:    "error",
  },
  warning: {
    wrapper: "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/30",
    text:    "text-amber-700 dark:text-amber-300",
    icon:    "warning",
  },
  success: {
    wrapper: "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/30",
    text:    "text-emerald-700 dark:text-emerald-300",
    icon:    "check_circle",
  },
  info: {
    wrapper: "bg-slate-50 dark:bg-white/[0.03] border-slate-100 dark:border-white/[0.06]",
    text:    "text-slate-500 dark:text-slate-400",
    icon:    "info",
  },
} as const;

interface AlertProps {
  variant?: keyof typeof variantStyles;
  children: React.ReactNode;
  className?: string;
}

export function Alert({ variant = "info", children, className }: AlertProps) {
  const styles = variantStyles[variant];
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
        styles.wrapper,
        styles.text,
        className
      )}
    >
      <span className={cn("material-symbols-outlined text-[18px] mt-0.5 shrink-0", styles.text)}>
        {styles.icon}
      </span>
      <span>{children}</span>
    </div>
  );
}
