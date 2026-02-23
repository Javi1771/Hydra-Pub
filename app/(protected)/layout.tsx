import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/db";
import { usuariosHydra } from "@/db/schema";
import { eq } from "drizzle-orm";
import { SidebarShell } from "./sidebar-shell";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [usuario] = await db
    .select()
    .from(usuariosHydra)
    .where(eq(usuariosHydra.idUsuarioHydra, user.id));

  if (!usuario) {
    await supabase.auth.signOut();
    redirect("/login");
  }

  return (
    <div className="flex h-screen overflow-hidden selection:bg-[var(--color-neon-cyan)] selection:text-slate-900 transition-colors duration-300">
<SidebarShell
        usuario={{
          nombre: usuario.nombre,
          apellidos: usuario.apellidos,
          role: usuario.role,
        }}
      />

      {/* Main content */}
      <main className="flex-1 relative z-10 flex flex-col h-screen overflow-y-auto min-w-0 bg-[#f1f5f9] dark:bg-[#0d1117]">
        {children}
      </main>

      {/* Botón flotante de tema — siempre visible en esquina superior derecha */}
      <ThemeToggle />
    </div>
  );
}
