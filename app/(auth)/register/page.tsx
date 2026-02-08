import Link from 'next/link';
import { RegisterForm } from '@/components/auth/register-form';

export const metadata = {
  title: 'Registrarse | Hydra',
};

export default function RegisterPage() {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Crear Cuenta
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Completa el formulario para registrarte
        </p>
      </div>

      <RegisterForm />

      <div className="text-center text-sm">
        <span className="text-zinc-600 dark:text-zinc-400">Ya tienes cuenta? </span>
        <Link
          href="/login"
          className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
        >
          Inicia Sesion
        </Link>
      </div>
    </div>
  );
}
