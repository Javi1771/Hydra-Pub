'use client';

import { useActionState, useEffect, useRef } from 'react';
import { notify } from '@/lib/notify';
import { login, type LoginState } from '@/app/(auth)/login/actions';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initialState);

  // Referencia para no disparar toasts en el render inicial
  const prevErrorsRef = useRef<LoginState['errors'] | undefined>(undefined);

  useEffect(() => {
    if (!state.errors) return;

    // Evitar re-disparar si las mismas instancia de errores ya se mostraron
    if (state.errors === prevErrorsRef.current) return;
    prevErrorsRef.current = state.errors;

    const formErrors = state.errors._form;

    if (formErrors?.length) {
      const msg = formErrors[0];

      if (msg.includes('Error inesperado') || msg.includes('consola')) {
        notify.serverError();
      } else {
        // ⚠️ No especificamos si es email o contraseña por seguridad
        notify.error(
          'Credenciales incorrectas',
          'No se pudo iniciar sesión. Verifica tus datos e intenta de nuevo.',
        );
      }
    }
  }, [state]);

  return (
    <form action={formAction} className="space-y-4">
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
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          placeholder="••••••"
          required
          error={state.errors?.password?.[0]}
        />
      </div>

      <Button type="submit" className="w-full" isLoading={pending}>
        Iniciar Sesión
      </Button>
    </form>
  );
}
