import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { LogoutButton } from '@/components/auth/logout-button';
import { db } from '@/db';
import { usuariosHydra } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const metadata = {
  title: 'Dashboard | Hydra',
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Si no hay usuario autenticado, redirigir a login
  if (!user) {
    redirect('/login');
  }

  // Obtener datos del usuario de nuestra tabla
  const [usuario] = await db
    .select()
    .from(usuariosHydra)
    .where(eq(usuariosHydra.idUsuarioHydra, user.id));

  // Si no existe el perfil en nuestra tabla, redirigir a login
  if (!usuario) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Hydra
          </h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {usuario.nombre} {usuario.apellidos}
            </span>
            <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {usuario.role}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Bienvenido, {usuario.nombre}!
          </h2>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Has iniciado sesion correctamente como <strong>{usuario.role}</strong>.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Username</p>
              <p className="font-medium text-zinc-900 dark:text-zinc-50">@{usuario.username}</p>
            </div>
            <div className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Email</p>
              <p className="font-medium text-zinc-900 dark:text-zinc-50">{usuario.email}</p>
            </div>
            <div className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Miembro desde</p>
              <p className="font-medium text-zinc-900 dark:text-zinc-50">
                {new Date(usuario.createdAt).toLocaleDateString('es-ES')}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
