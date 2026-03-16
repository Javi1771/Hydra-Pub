import { forwardRef, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

// ─── Select ────────────────────────────────────────────────────────────────────

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: string;
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, children, ...props }, ref) => {
    return (
      <div className="space-y-1">
        <select
          ref={ref}
          className={cn(
            "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800",
            "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30",
            "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200",
            "transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
            error && "border-red-400 focus:border-red-400 focus:ring-red-400/30",
            className
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    );
  }
);
Select.displayName = "Select";

export { Select };
