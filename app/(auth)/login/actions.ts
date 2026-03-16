'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { z } from 'zod';

const loginSchema = z.object({
  email: z.string().email('Email invalido'),
  password: z.string().min(1, 'La contrasena es requerida'),
});

export type LoginState = {
  errors?: {
    email?: string[];
    password?: string[];
    _form?: string[];
  };
  success?: boolean;
};

export async function login(
  prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  console.log('[LOGIN] Iniciando login...');

  const rawData = {
    email: formData.get('email'),
    password: formData.get('password'),
  };

  console.log('[LOGIN] Email:', rawData.email);

  const validatedFields = loginSchema.safeParse(rawData);

  if (!validatedFields.success) {
    console.log('[LOGIN] Error de validacion:', validatedFields.error.flatten().fieldErrors);
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { email, password } = validatedFields.data;

  try {
    const supabase = await createClient();

    console.log('[LOGIN] Intentando autenticar con Supabase...');

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.error('[LOGIN] Error de Supabase Auth:', error.message, error);
      return {
        errors: {
          _form: ['Email o contrasena incorrectos'],
        },
      };
    }

    if (!data.session) {
      console.error('[LOGIN] No se creo sesion');
      return {
        errors: {
          _form: ['No se pudo iniciar sesion. Intenta de nuevo.'],
        },
      };
    }

    console.log('[LOGIN] Login exitoso, usuario:', data.user?.id);
    console.log('[LOGIN] Redirigiendo a dashboard...');

    revalidatePath('/', 'layout');
    redirect('/dashboard?login=success');
  } catch (err) {
    // redirect() lanza un error especial que no debemos capturar
    if (err instanceof Error && err.message === 'NEXT_REDIRECT') {
      throw err;
    }
    console.error('[LOGIN] Error inesperado:', err);
    return {
      errors: {
        _form: ['Error inesperado. Revisa la consola del servidor.'],
      },
    };
  }
}

export async function logout() {
  console.log('[LOGOUT] Cerrando sesion...');

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('[LOGOUT] Error:', error.message);
    } else {
      console.log('[LOGOUT] Sesion cerrada exitosamente');
    }

    revalidatePath('/', 'layout');
    redirect('/login');
  } catch (err) {
    if (err instanceof Error && err.message === 'NEXT_REDIRECT') {
      throw err;
    }
    console.error('[LOGOUT] Error inesperado:', err);
    redirect('/login');
  }
}
