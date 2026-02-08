'use client';

import { useActionState } from 'react';
import { login, type LoginState } from '@/app/(auth)/login/actions';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initialState);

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

      <div className="space-y-2">
        <Label htmlFor="password">Contrasena</Label>
        <Input
          id="password"
          name="password"
          type="password"
          placeholder="******"
          required
          error={state.errors?.password?.[0]}
        />
      </div>

      <Button type="submit" className="w-full" isLoading={pending}>
        Iniciar Sesion
      </Button>
    </form>
  );
}
