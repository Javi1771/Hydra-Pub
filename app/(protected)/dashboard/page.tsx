import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { usuariosHydra } from "@/db/schema";
import { eq } from "drizzle-orm";
import { LoginSuccessToast } from "./login-success-toast";
import { HeaderDate } from "./header-date";
import GenerarRecibosWidget from "./generar-recibos-widget";

export const metadata = {
  title: "Dashboard | Hydra",
};

export default async function DashboardPage() {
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
    redirect("/login");
  }

  return (
    <>
      <Suspense>
        <LoginSuccessToast />
      </Suspense>

      {/* Top Bar */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        {/* ── Izquierda: contexto de página ── */}
        <div className="flex flex-col justify-center gap-0.5 pl-10 sm:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">grid_view</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Dashboard</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Bienvenido,{' '}
            <span className="text-[var(--color-primary)] dark:text-blue-400">
              {usuario.nombre}
            </span>
          </h2>
        </div>

        {/* ── Derecha: info funcional ── */}
        <div className="flex items-center gap-3 shrink-0">

          {/* Fecha actual — oculta en móvil */}
          <div className="hidden sm:flex">
            <HeaderDate />
          </div>

          {/* Rol del usuario */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg
            bg-blue-50 dark:bg-blue-500/10
            border border-blue-200 dark:border-blue-500/20">
            <span className="material-symbols-outlined text-[15px] text-blue-600 dark:text-blue-400">
              manage_accounts
            </span>
            <span className="text-[13px] font-medium text-blue-700 dark:text-blue-400 capitalize">
              {usuario.role}
            </span>
          </div>

          {/* Separador — oculto en móvil */}
          <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-white/10" />

          {/* Notificaciones */}
          <button className="relative w-9 h-9 flex items-center justify-center rounded-lg
            text-slate-500 dark:text-slate-400
            hover:text-slate-800 dark:hover:text-white
            hover:bg-slate-100 dark:hover:bg-white/5
            border border-transparent hover:border-slate-200 dark:hover:border-white/8
            transition-all">
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            <span className="absolute top-1.5 right-1.5 w-[17px] h-[17px]
              bg-blue-500 rounded-full flex items-center justify-center
              ring-2 ring-white dark:ring-[#0d1117]">
              <span className="text-[9px] font-bold text-white leading-none">3</span>
            </span>
          </button>

        </div>
      </header>

      {/* Dashboard Content */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6 md:space-y-8">
        {/* Stats Cards Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Card 1 — Tráfico */}
          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-blue-500/15 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-blue-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-10 -top-10 w-40 h-40 bg-blue-500/15 dark:bg-blue-500/20 rounded-full blur-[55px] group-hover:bg-blue-500/28 transition-all duration-500" />
            <div className="flex justify-between items-start mb-5 relative z-10">
              <div className="p-3 bg-blue-50 dark:bg-blue-500/15 rounded-xl border border-blue-200/60 dark:border-blue-500/25 shadow-sm">
                <span className="material-symbols-outlined text-[22px] text-blue-600 dark:text-blue-400">trending_up</span>
              </div>
              <span className="text-blue-600 dark:text-blue-400 text-xs font-semibold bg-blue-50 dark:bg-blue-500/15 px-2.5 py-1 rounded-full border border-blue-200/60 dark:border-blue-500/25">+15%</span>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">Tráfico semanal</p>
              <h3 className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight">12.5k</h3>
            </div>
          </div>
          {/* Card 2 — Usuarios */}
          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-violet-500/15 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-violet-400 to-purple-500 rounded-t-2xl" />
            <div className="absolute -right-10 -top-10 w-40 h-40 bg-violet-500/15 dark:bg-violet-500/20 rounded-full blur-[55px] group-hover:bg-violet-500/28 transition-all duration-500" />
            <div className="flex justify-between items-start mb-5 relative z-10">
              <div className="p-3 bg-violet-50 dark:bg-violet-500/15 rounded-xl border border-violet-200/60 dark:border-violet-500/25 shadow-sm">
                <span className="material-symbols-outlined text-[22px] text-violet-600 dark:text-violet-400">group_add</span>
              </div>
              <span className="text-violet-600 dark:text-violet-400 text-xs font-semibold bg-violet-50 dark:bg-violet-500/15 px-2.5 py-1 rounded-full border border-violet-200/60 dark:border-violet-500/25">+8%</span>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">Nuevos usuarios</p>
              <h3 className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight">842</h3>
            </div>
          </div>
          {/* Card 3 — Sesión */}
          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-amber-500/15 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-amber-400 to-orange-400 rounded-t-2xl" />
            <div className="absolute -right-10 -top-10 w-40 h-40 bg-amber-500/15 dark:bg-amber-500/20 rounded-full blur-[55px] group-hover:bg-amber-500/28 transition-all duration-500" />
            <div className="flex justify-between items-start mb-5 relative z-10">
              <div className="p-3 bg-amber-50 dark:bg-amber-500/15 rounded-xl border border-amber-200/60 dark:border-amber-500/25 shadow-sm">
                <span className="material-symbols-outlined text-[22px] text-amber-600 dark:text-amber-400">timer</span>
              </div>
              <span className="text-amber-600 dark:text-amber-400 text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 rounded-full border border-amber-200/60 dark:border-amber-500/25">-2%</span>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">Tiempo de sesión</p>
              <h3 className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight">4m 32s</h3>
            </div>
          </div>
        </div>

        {/* Acciones rápidas */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Acciones rápidas
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Operaciones frecuentes del ciclo de cobro mensual
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <GenerarRecibosWidget />
          </div>
        </div>

        {/* Chart Section */}
        <div className="glass-panel rounded-2xl p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Resumen de rendimiento</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm">Tráfico vs. Conversiones — últimos 30 días</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button className="px-4 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-[var(--glass-panel-border)] transition">Semana</button>
              <button className="px-4 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-primary)] text-white">Mes</button>
            </div>
          </div>
          {/* Mock Chart Visualization */}
          <div className="w-full h-64 relative flex items-end justify-between gap-2 px-4">
            {/* Grid Lines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              {[0,1,2,3,4].map(i => (
                <div key={i} className="w-full h-px bg-slate-200 dark:bg-slate-700/60"></div>
              ))}
            </div>
            {/* Bars */}
            <div className="w-full h-full flex items-end justify-between z-10 pt-8">
              {[40,60,50,75,65,85,70,95,60,50,75,65].map((h, i) => (
                <div
                  key={i}
                  className="w-[4%] rounded-t-sm transition-all duration-300 relative"
                  style={{ height: `${h}%` }}
                >
                  {/* Bar fill */}
                  <div className="absolute inset-0 rounded-t-sm bg-gradient-to-t from-blue-500/15 dark:from-blue-500/20 to-blue-500/40 dark:to-blue-500/50 hover:to-blue-500/60 transition-all duration-300"></div>
                  {/* Top accent — sin glow */}
                  <div className="absolute top-0 w-full h-[3px] rounded-full bg-blue-500 dark:bg-blue-400 opacity-70"></div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Activity Table (Simplified) */}
        <div className="glass-panel rounded-2xl p-6">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">Proyectos recientes</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/5">
                  <th className="px-6 py-3 rounded-l-lg font-medium">Nombre</th>
                  <th className="px-6 py-3 font-medium">Estado</th>
                  <th className="px-6 py-3 font-medium">Equipo</th>
                  <th className="px-6 py-3 rounded-r-lg font-medium">Progreso</th>
                </tr>
              </thead>
              <tbody className="text-slate-600 dark:text-slate-400">
                <tr className="border-b border-slate-100 dark:border-[var(--glass-panel-border)] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-900 dark:text-white">Hydra UI Kit</td>
                  <td className="px-6 py-4">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">Activo</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex -space-x-2">
                      <div className="w-7 h-7 rounded-full bg-blue-200 dark:bg-slate-700 border-2 border-white dark:border-slate-900"></div>
                      <div className="w-7 h-7 rounded-full bg-violet-200 dark:bg-slate-600 border-2 border-white dark:border-slate-900"></div>
                      <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-500 border-2 border-white dark:border-slate-900"></div>
                    </div>
                  </td>
                  <td className="px-6 py-4 w-48">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5">
                        <div className="bg-[var(--color-primary)] h-1.5 rounded-full" style={{ width: '75%' }}></div>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 w-8 shrink-0">75%</span>
                    </div>
                  </td>
                </tr>
                <tr className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-900 dark:text-white">Dashboard V2</td>
                  <td className="px-6 py-4">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">Pendiente</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex -space-x-2">
                      <div className="w-7 h-7 rounded-full bg-blue-200 dark:bg-slate-700 border-2 border-white dark:border-slate-900"></div>
                      <div className="w-7 h-7 rounded-full bg-violet-200 dark:bg-slate-600 border-2 border-white dark:border-slate-900"></div>
                    </div>
                  </td>
                  <td className="px-6 py-4 w-48">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5">
                        <div className="bg-[var(--color-primary)] h-1.5 rounded-full" style={{ width: '45%' }}></div>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 w-8 shrink-0">45%</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
