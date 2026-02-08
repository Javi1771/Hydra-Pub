'use client';

import { useActionState } from 'react';
import { register, type RegisterState } from '@/app/(auth)/register/actions';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const initialState: RegisterState = {};

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(register, initialState);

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

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="nombre">Nombre</Label>
          <Input
            id="nombre"
            name="nombre"
            type="text"
            placeholder="Juan"
            required
            error={state.errors?.nombre?.[0]}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="apellidos">Apellidos</Label>
          <Input
            id="apellidos"
            name="apellidos"
            type="text"
            placeholder="Perez"
            required
            error={state.errors?.apellidos?.[0]}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="username">Nombre de Usuario</Label>
        <Input
          id="username"
          name="username"
          type="text"
          placeholder="juanperez"
          required
          error={state.errors?.username?.[0]}
        />
      </div>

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

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirmar Contrasena</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          placeholder="******"
          required
          error={state.errors?.confirmPassword?.[0]}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="role">Tipo de Cuenta</Label>
        <select
          id="role"
          name="role"
          className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:focus-visible:ring-zinc-300"
          defaultValue="jornalero"
        >
          <option value="jornalero">Jornalero</option>
          <option value="administrador">Administrador</option>
        </select>
      </div>

      <Button type="submit" className="w-full" isLoading={pending}>
        Registrarse
      </Button>
    </form>
  );
}
