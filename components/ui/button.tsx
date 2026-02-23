import { forwardRef, ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'outline' | 'ghost';
  isLoading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        className={cn(
          'inline-flex items-center justify-center rounded-lg text-sm font-semibold',
          'transition-all duration-200 focus-visible:outline-none focus-visible:ring-2',
          'focus-visible:ring-cyan-400/40 disabled:pointer-events-none disabled:opacity-50',
          'h-10 px-4 py-2',
          {
            // ── Primary: gradiente teal/ocean del login ──────────────────────
            'text-white tracking-wide shadow-[0_4px_20px_rgba(13,109,140,.35),0_2px_6px_rgba(0,0,0,.15)] hover:shadow-[0_6px_28px_rgba(13,109,140,.50),0_4px_12px_rgba(0,0,0,.18)] hover:-translate-y-px active:translate-y-0':
              variant === 'default',

            // ── Outline: bordes slate limpios ────────────────────────────────
            'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 dark:border-white/10 dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/5 dark:hover:border-white/20':
              variant === 'outline',

            // ── Ghost: fondo mínimo ──────────────────────────────────────────
            'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/8':
              variant === 'ghost',
          },
          className
        )}
        style={
          variant === 'default'
            ? { background: 'linear-gradient(135deg, #0A4F6F 0%, #0C6D8C 52%, #1592AB 100%)' }
            : undefined
        }
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
        ) : null}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export { Button };
