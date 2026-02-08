import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();

  // Test connection by querying Supabase auth settings
  const { error } = await supabase.auth.getSession();

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex min-h-screen w-full max-w-3xl flex-col items-center justify-center gap-8 px-16 py-32">
        <h1 className="text-3xl font-semibold text-black dark:text-zinc-50">
          Hydra 1.0
        </h1>
        <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
          <p className="text-lg text-zinc-600 dark:text-zinc-400">
            Supabase connection:{" "}
            <span
              className={error ? "text-red-500" : "text-green-500"}
            >
              {error ? `Error: ${error.message}` : "Connected"}
            </span>
          </p>
        </div>
        <Link
          href="/registro-socios"
          className="rounded bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700"
        >
          Registro de Socios
        </Link>
      </main>
    </div>
  );
}
