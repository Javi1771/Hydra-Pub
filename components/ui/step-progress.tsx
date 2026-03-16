// ─── StepProgress ──────────────────────────────────────────────────────────────
// Generic multi-step progress bar used in wizard modals.

interface Step<K extends string> {
  key: K;
  label: string;
}

interface StepProgressProps<K extends string> {
  steps: Step<K>[];
  currentStep: K;
  /** Optional mapping from currentStep → logical group key (for multi-page steps) */
  groupMap?: Record<string, K>;
}

export function StepProgress<K extends string>({
  steps,
  currentStep,
  groupMap,
}: StepProgressProps<K>) {
  const resolvedCurrent: K = groupMap
    ? (groupMap[currentStep] ?? currentStep)
    : currentStep;

  const stepKeys = steps.map((s) => s.key);
  const currentIdx = stepKeys.indexOf(resolvedCurrent);

  return (
    <div className="flex items-center px-6 py-3 border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-white/[0.01]">
      {steps.map(({ key, label }, i) => {
        const sIdx = stepKeys.indexOf(key);
        const isCompleted = sIdx < currentIdx;
        const isCurrent = key === resolvedCurrent;

        return (
          <div key={key} className={`flex items-center ${i < steps.length - 1 ? "flex-1" : ""}`}>
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                  isCompleted
                    ? "bg-[#0C6D8C] text-white"
                    : isCurrent
                    ? "bg-[#0C6D8C] text-white ring-2 ring-offset-1 ring-[#1592AB]/40 dark:ring-offset-[#131c2e]"
                    : "bg-slate-200 dark:bg-white/[0.10] text-slate-400 dark:text-slate-500"
                }`}
              >
                {isCompleted ? "✓" : i + 1}
              </div>
              <span
                className={`text-[11px] font-medium transition-colors ${
                  isCurrent
                    ? "text-[#0C6D8C] dark:text-[var(--color-neon-cyan)]"
                    : isCompleted
                    ? "text-slate-600 dark:text-slate-400"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div
                className={`h-px flex-1 mx-3 transition-colors ${
                  isCompleted ? "bg-[#0C6D8C]/40" : "bg-slate-200 dark:bg-white/[0.08]"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
