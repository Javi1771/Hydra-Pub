import Link from 'next/link';
import { LoginForm } from '@/components/auth/login-form';

export const metadata = {
  title: 'Iniciar Sesion | Hydra',
};

export default function LoginPage() {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Iniciar Sesion
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Ingresa tus credenciales para acceder
        </p>
      </div>

      <LoginForm />

      <div className="text-center text-sm">
        <Link
          href="/forgot-password"
          className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Olvidaste tu contrasena?
        </Link>
      </div>

      <div className="text-center text-sm">
        <span className="text-zinc-600 dark:text-zinc-400">No tienes cuenta? </span>
        <Link
          href="/register"
          className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
        >
          Registrate
        </Link>
      </div>
    </div>
  );
}
