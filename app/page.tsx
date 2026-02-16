import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-950">
      <div className="flex flex-col items-center gap-8 px-6 text-center">
        {/* Logo */}
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600">
          <span className="text-2xl font-bold text-white">H</span>
        </div>

        <div className="space-y-3">
          <h1 className="text-4xl font-bold text-zinc-900 dark:text-zinc-50">
            Hydra 1.0
          </h1>
          <p className="max-w-md text-lg text-zinc-500 dark:text-zinc-400">
            Sistema de Gestión de Socios
          </p>
        </div>

        <Link
          href="/login"
          className="rounded-lg bg-blue-600 px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          Iniciar sesión
        </Link>
      </div>
    </div>
  );
}
