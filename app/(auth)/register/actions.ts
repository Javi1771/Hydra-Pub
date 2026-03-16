'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { z } from 'zod';

const registerSchema = z.object({
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  apellidos: z.string().min(2, 'Los apellidos deben tener al menos 2 caracteres'),
  username: z.string()
    .min(3, 'El username debe tener al menos 3 caracteres')
    .regex(/^[a-zA-Z0-9_]+$/, 'Solo letras, numeros y guion bajo'),
  email: z.string().email('Email invalido'),
  password: z.string().min(6, 'La contrasena debe tener al menos 6 caracteres'),
  confirmPassword: z.string(),
  role: z.enum(['administrador', 'jornalero']).default('jornalero'),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Las contrasenas no coinciden',
  path: ['confirmPassword'],
});

export type RegisterState = {
  errors?: {
    nombre?: string[];
    apellidos?: string[];
    username?: string[];
    email?: string[];
    password?: string[];
    confirmPassword?: string[];
    role?: string[];
    _form?: string[];
  };
  success?: boolean;
  message?: string;
};

export async function register(
  prevState: RegisterState,
  formData: FormData
): Promise<RegisterState> {
  console.log('[REGISTER] Iniciando registro...');

  const rawData = {
    nombre: formData.get('nombre'),
    apellidos: formData.get('apellidos'),
    username: formData.get('username'),
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
    role: formData.get('role') || 'jornalero',
  };

  console.log('[REGISTER] Datos recibidos:', {
    ...rawData,
    password: '***',
    confirmPassword: '***'
  });

  const validatedFields = registerSchema.safeParse(rawData);

  if (!validatedFields.success) {
    console.log('[REGISTER] Error de validacion:', validatedFields.error.flatten().fieldErrors);
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { email, password, nombre, apellidos, username, role } = validatedFields.data;

  const supabase = await createClient();

  console.log('[REGISTER] Intentando crear usuario en Supabase Auth...');

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        nombre,
        apellidos,
        username,
        role,
      },
    },
  });

  if (error) {
    console.error('[REGISTER] Error de Supabase Auth:', error.message);
    return {
      errors: {
        _form: [error.message],
      },
    };
  }

  console.log('[REGISTER] Respuesta de Supabase:', {
    user: data.user?.id,
    email: data.user?.email,
    session: !!data.session,
  });

  // Si el usuario se creó y la sesión existe, redirigir al dashboard
  if (data.session) {
    console.log('[REGISTER] Sesion creada, redirigiendo a dashboard...');
    revalidatePath('/', 'layout');
    redirect('/dashboard');
  }

  // Si requiere confirmación de email
  if (data.user && !data.session) {
    console.log('[REGISTER] Usuario creado pero requiere confirmacion de email');
    return {
      success: true,
      message: 'Revisa tu email para confirmar tu cuenta.',
    };
  }

  console.error('[REGISTER] Estado inesperado - sin usuario ni sesion');
  return {
    errors: {
      _form: ['Error al crear la cuenta. Intenta de nuevo.'],
    },
  };
}
