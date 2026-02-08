import { forwardRef, LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const Label = forwardRef<
  HTMLLabelElement,
  LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn(
      'text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
      'text-zinc-900 dark:text-zinc-50',
      className
    )}
    {...props}
  />
));
Label.displayName = 'Label';

export { Label };
