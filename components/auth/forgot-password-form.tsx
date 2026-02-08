'use client';

import { useActionState } from 'react';
import { forgotPassword, type ForgotPasswordState } from '@/app/(auth)/forgot-password/actions';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const initialState: ForgotPasswordState = {};

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotPassword, initialState);

  if (state.success) {
    return (
      <div className="rounded-md bg-green-50 p-4 text-center dark:bg-green-900/20">
        <p className="text-sm text-green-600 dark:text-green-400">
          {state.message}
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state.errors?._form && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-500 dark:bg-red-900/20">
          {state.errors._form.join(', ')}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="tu@email.com"
          required
          error={state.errors?.email?.[0]}
        />
      </div>

      <Button type="submit" className="w-full" isLoading={pending}>
        Enviar enlace de recuperacion
      </Button>
    </form>
  );
}
