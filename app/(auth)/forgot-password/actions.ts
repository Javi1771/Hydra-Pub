'use server';

import { createClient } from '@/lib/supabase/server';
import { z } from 'zod';

const forgotPasswordSchema = z.object({
  email: z.string().email('Email invalido'),
});

export type ForgotPasswordState = {
  errors?: {
    email?: string[];
    _form?: string[];
  };
  success?: boolean;
  message?: string;
};

export async function forgotPassword(
  prevState: ForgotPasswordState,
  formData: FormData
): Promise<ForgotPasswordState> {
  const validatedFields = forgotPasswordSchema.safeParse({
    email: formData.get('email'),
  });

  if (!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { email } = validatedFields.data;
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return {
      errors: {
        _form: [error.message],
      },
    };
  }

  return {
    success: true,
    message: 'Revisa tu email para restablecer tu contrasena.',
  };
}
