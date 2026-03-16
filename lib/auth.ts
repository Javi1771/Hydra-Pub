import { createClient } from '@/lib/supabase/server';
import { db } from '@/db';
import { usuariosHydra } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { cache } from 'react';

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const [usuario] = await db
    .select()
    .from(usuariosHydra)
    .where(eq(usuariosHydra.idUsuarioHydra, user.id));

  return usuario ?? null;
});

export const requireUser = async () => {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Unauthorized');
  }
  return user;
};

export const requireAdmin = async () => {
  const user = await requireUser();
  if (user.role !== 'administrador') {
    throw new Error('Forbidden');
  }
  return user;
};
