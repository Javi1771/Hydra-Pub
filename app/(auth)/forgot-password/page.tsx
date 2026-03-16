import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';

export const metadata = {
  title: 'Recuperar Contrasena | Hydra',
};

export default function ForgotPasswordPage() {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Recuperar Contrasena
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Ingresa tu email para recibir un enlace de recuperacion
        </p>
      </div>

      <ForgotPasswordForm />

      <div className="text-center text-sm">
        <Link
          href="/login"
          className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
        >
          Volver al inicio de sesion
        </Link>
      </div>
    </div>
  );
}
