"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useData } from "@/lib/use-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  obtenerLecturasRecientes,
  obtenerEstadisticasLecturas,
  sincronizarLectura,
  type LecturaConMedidor,
} from "./actions";
import {
  getAllLecturasLocales,
  getLecturasByEstado,
  deleteLecturaLocal,
  updateLecturaLocalEstado,
  base64ToBlob,
} from "@/lib/lecturas-idb";
import { createClient } from "@/lib/supabase/client";
import type {
  LecturaLocal,
  LecturaTabla,
  EstadisticasLecturas,
} from "@/types/lecturas";
import TomarLecturaModal from "./tomar-lectura-modal";

// ─── Helpers de formato ───────────────────────────────────────────────────────

function fmtConsumo(val: number) {
  return val.toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtFechaHora(iso: string) {
  return new Date(iso).toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ─── Badge de estado ──────────────────────────────────────────────────────────

function EstadoBadge({ estado }: { estado: string }) {
  const map: Record<string, string> = {
    sincronizado: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20",
    pendiente:    "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
    error:        "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20",
  };
  const labels: Record<string, string> = {
    sincronizado: "Sincronizado",
    pendiente:    "Pendiente",
    error:        "Error",
  };
  return (
    <span className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium ${map[estado] ?? "bg-slate-100 text-slate-600"}`}>
      {labels[estado] ?? estado}
    </span>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function LecturasPage() {
  const isOnline = useSyncExternalStore(
    (cb) => {
      window.addEventListener("online",  cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online",  cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true, // snapshot SSR: asumir online
  );

  const { data: { lecturas, stats }, loading, reload: reloadRemote } = useData(
    async () => {
      const [l, s] = await Promise.all([
        obtenerLecturasRecientes(50),
        obtenerEstadisticasLecturas(),
      ]);
      return { lecturas: l, stats: s };
    },
    {
      lecturas: [] as LecturaConMedidor[],
      stats: {
        consumo_promedio: 0,
        consumo_total: 0,
        lecturas_hoy: 0,
        total_medidores_activos: 0,
      } as EstadisticasLecturas,
    },
  );

  const [locales, setLocales] = useState<LecturaLocal[]>([]);

  const [sincronizando, setSincronizando]   = useState(false);
  const [modalOpen,     setModalOpen]       = useState(false);
  const [busqueda,      setBusqueda]        = useState("");
  const [estadoFiltro,  setEstadoFiltro]    = useState("");

  // isOnline ya se maneja con useSyncExternalStore arriba — no se necesita useEffect para esto

  // ─── Carga de datos locales ────────────────────────────────────────────────
  // .then() en lugar de async/await para que React 19 no detecte setState "síncrono"
  const loadLocal = useCallback(() => {
    getAllLecturasLocales().then(setLocales);
  }, []);

  useEffect(() => {
    loadLocal();
  }, [loadLocal]);

  // ─── Datos derivados ───────────────────────────────────────────────────────

  const errores    = useMemo(() => locales.filter((l) => l.estado === "error"),    [locales]);
  const pendientes = useMemo(() => locales.filter((l) => l.estado === "pendiente"), [locales]);

  const lecturasMerged = useMemo<LecturaTabla[]>(() => {
    const remotas: LecturaTabla[] = lecturas.map((l) => ({
      id:               l.id,
      numero_serie:     l.numero_serie,
      socio_nombre:     l.socio_nombre,
      lectura_anterior: Number(l.lectura_anterior),
      lectura_actual:   Number(l.lectura_actual),
      consumo:          Number(l.consumo),
      fecha_hora:       l.fecha_hora,
      estado:           l.estado as "sincronizado" | "pendiente" | "error",
      foto_url:         l.foto_url,
      isLocal:          false,
    }));

    const localesMapped: LecturaTabla[] = locales.map((l) => ({
      id:               l.id,
      numero_serie:     l.numero_serie,
      socio_nombre:     l.socio_nombre,
      lectura_anterior: l.lectura_anterior,
      lectura_actual:   l.lectura_actual,
      consumo:          l.consumo,
      fecha_hora:       l.fecha_hora,
      estado:           l.estado,
      foto_url:         null,
      isLocal:          true,
    }));

    return [...localesMapped, ...remotas].sort(
      (a, b) => new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime()
    );
  }, [lecturas, locales]);

  const statsDisplay = useMemo(() => {
    const inicioMes = new Date();
    inicioMes.setDate(1);
    inicioMes.setHours(0, 0, 0, 0);

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const localMes   = locales.filter((l) => new Date(l.fecha_hora) >= inicioMes);
    const localHoy   = locales.filter((l) => new Date(l.fecha_hora) >= hoy);
    const totalLocal = localMes.reduce((a, b) => a + b.consumo, 0);

    return {
      consumo_total:           Math.round((stats.consumo_total + totalLocal) * 100) / 100,
      consumo_promedio:        stats.consumo_promedio,
      lecturas_hoy:            stats.lecturas_hoy + localHoy.length,
      lecturas_mes:            stats.lecturas_mes + localMes.length,
      total_medidores_activos: stats.total_medidores_activos,
    };
  }, [stats, locales]);

  const lecturasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return lecturasMerged.filter((l) => {
      const matchQ =
        !q ||
        l.numero_serie.toLowerCase().includes(q) ||
        l.socio_nombre.toLowerCase().includes(q);
      const matchE = !estadoFiltro || l.estado === estadoFiltro;
      return matchQ && matchE;
    });
  }, [lecturasMerged, busqueda, estadoFiltro]);

  // ─── Sincronización ────────────────────────────────────────────────────────
  async function handleSincronizar() {
    if (!isOnline) return;
    setSincronizando(true);

    const pend     = await getLecturasByEstado("pendiente");
    const supabase = createClient();

    for (const lec of pend) {
      try {
        let fotoUrl: string | null = null;

        if (lec.foto_base64) {
          const blob     = base64ToBlob(lec.foto_base64);
          const fileName = `lectura_${lec.id}_${Date.now()}.jpg`;
          const { data: up } = await supabase.storage
            .from("lecturas-fotos")
            .upload(fileName, blob, { contentType: "image/jpeg" });
          if (up) {
            fotoUrl = supabase.storage
              .from("lecturas-fotos")
              .getPublicUrl(up.path).data.publicUrl;
          }
        }

        const result = await sincronizarLectura({ ...lec, foto_url: fotoUrl });

        if (result.success) {
          await deleteLecturaLocal(lec.id);
        } else {
          await updateLecturaLocalEstado(lec.id, "error", result.error);
        }
      } catch (err) {
        await updateLecturaLocalEstado(
          lec.id,
          "error",
          err instanceof Error ? err.message : "Error desconocido"
        );
      }
    }

    setSincronizando(false);
    await loadLocal();
    reloadRemote();
  }

  function handleSuccess() {
    loadLocal();
    reloadRemote();
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── Header sticky ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        {/* Izquierda: contexto + indicador de conexión */}
        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">speed</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Medidores</span>
          </div>
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
              Lecturas de Medidor
            </h2>
            <span className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium ${
              isOnline
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
            }`}>
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${isOnline ? "bg-emerald-500" : "bg-amber-500"}`} />
              {isOnline ? "En línea" : "Sin conexión"}
            </span>
          </div>
        </div>

        {/* Derecha: acciones */}
        <div className="flex items-center gap-2 shrink-0">
          {pendientes.length > 0 && (
            <Button
              variant="outline"
              onClick={handleSincronizar}
              isLoading={sincronizando}
              disabled={!isOnline || sincronizando}
              className="hidden sm:inline-flex"
            >
              <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              Sincronizar ({pendientes.length})
            </Button>
          )}
          <Button onClick={() => setModalOpen(true)}>
            <svg className="mr-0 sm:mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span className="hidden sm:inline">Tomar Lectura</span>
          </Button>
        </div>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* Cards de alerta: errores + pendientes */}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Card errores */}
          <div className={`rounded-xl border p-5 transition-colors ${
            errores.length > 0
              ? "border-red-200 bg-red-50/80 dark:border-red-800/40 dark:bg-red-950/25"
              : "glass-panel"
          }`}>
            <div className="flex items-start gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                errores.length > 0
                  ? "bg-red-100 dark:bg-red-900/50"
                  : "bg-slate-100 dark:bg-white/8"
              }`}>
                <svg
                  className={`h-5 w-5 ${errores.length > 0 ? "text-red-600" : "text-slate-400"}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
              </span>
              <div className="flex-1">
                <p className={`font-semibold ${errores.length > 0 ? "text-red-700 dark:text-red-400" : "text-slate-700 dark:text-slate-300"}`}>
                  {errores.length > 0
                    ? `${errores.length} error${errores.length !== 1 ? "es" : ""} de sincronización`
                    : "Sin errores de sincronización"}
                </p>
                {errores.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {errores.slice(0, 3).map((e) => (
                      <li key={e.id} className="text-xs text-red-600 dark:text-red-400">
                        · {e.numero_serie} — {e.error_mensaje ?? "Error desconocido"}
                      </li>
                    ))}
                    {errores.length > 3 && (
                      <li className="text-xs text-red-400">y {errores.length - 3} más...</li>
                    )}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">Todos los registros se han sincronizado correctamente.</p>
                )}
              </div>
            </div>
          </div>

          {/* Card pendientes */}
          <div className={`rounded-xl border p-5 transition-colors ${
            pendientes.length > 0
              ? "border-amber-200 bg-amber-50/80 dark:border-amber-800/40 dark:bg-amber-950/25"
              : "glass-panel"
          }`}>
            <div className="flex items-start gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                pendientes.length > 0
                  ? "bg-amber-100 dark:bg-amber-900/50"
                  : "bg-slate-100 dark:bg-white/8"
              }`}>
                <svg
                  className={`h-5 w-5 ${pendientes.length > 0 ? "text-amber-600" : "text-slate-400"}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </span>
              <div className="flex-1">
                <p className={`font-semibold ${pendientes.length > 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-700 dark:text-slate-300"}`}>
                  {pendientes.length > 0
                    ? `${pendientes.length} registro${pendientes.length !== 1 ? "s" : ""} pendiente${pendientes.length !== 1 ? "s" : ""} de subir`
                    : "Sin registros pendientes"}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {pendientes.length > 0
                    ? "Guardados localmente. Usa «Sincronizar» cuando tengas señal."
                    : "Todo está sincronizado con el servidor."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          {/* Consumo promedio */}
          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-blue-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-blue-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-blue-500/15 dark:bg-blue-500/20 rounded-full blur-[40px] group-hover:bg-blue-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-blue-50 dark:bg-blue-500/15 rounded-xl border border-blue-200/60 dark:border-blue-500/25">
                <span className="material-symbols-outlined text-[20px] text-blue-600 dark:text-blue-400">water_drop</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Consumo promedio</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">
                {fmtConsumo(statsDisplay.consumo_promedio)}<span className="text-base font-normal text-slate-400 ml-1">m³</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Por registro sincronizado</p>
            </div>
          </div>

          {/* Consumo total */}
          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-cyan-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-cyan-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-cyan-500/15 dark:bg-cyan-500/20 rounded-full blur-[40px] group-hover:bg-cyan-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-cyan-50 dark:bg-cyan-500/15 rounded-xl border border-cyan-200/60 dark:border-cyan-500/25">
                <span className="material-symbols-outlined text-[20px] text-cyan-600 dark:text-cyan-400">water</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Consumo total</p>
              <p className="text-3xl font-bold text-[var(--color-primary)] dark:text-blue-400">
                {fmtConsumo(statsDisplay.consumo_total)}<span className="text-base font-normal text-slate-400 ml-1">m³</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Incluye pendientes locales</p>
            </div>
          </div>

          {/* Lecturas del mes */}
          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-violet-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-violet-400 to-purple-500 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-violet-500/15 dark:bg-violet-500/20 rounded-full blur-[40px] group-hover:bg-violet-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-violet-50 dark:bg-violet-500/15 rounded-xl border border-violet-200/60 dark:border-violet-500/25">
                <span className="material-symbols-outlined text-[20px] text-violet-600 dark:text-violet-400">speed</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Lecturas del mes</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">
                {statsDisplay.lecturas_mes}
                <span className="text-base font-normal text-slate-400"> / {statsDisplay.total_medidores_activos}</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                <span className="font-semibold text-violet-500 dark:text-violet-400">{statsDisplay.lecturas_hoy}</span>
                {" "}hoy · vs. medidores activos
              </p>
            </div>
          </div>
        </div>

        {/* Filtros */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <Input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por serie o titular..."
              className="pl-9"
            />
          </div>

          <select
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800
              focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30
              dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200
              transition-colors sm:w-44"
          >
            <option value="">Todos los estados</option>
            <option value="sincronizado">Sincronizado</option>
            <option value="pendiente">Pendiente</option>
            <option value="error">Error</option>
          </select>

          {(busqueda || estadoFiltro) && (
            <button
              type="button"
              onClick={() => { setBusqueda(""); setEstadoFiltro(""); }}
              className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Tabla */}
        <div className="glass-panel overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[540px]">
              <thead>
                <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                  <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Medidor / Titular</th>
                  <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Ant.</th>
                  <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Act.</th>
                  <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Consumo</th>
                  <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Fecha / Hora</th>
                  <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Estado</th>
                </tr>
              </thead>
              <tbody>
                {lecturasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                      {loading
                        ? "Cargando registros..."
                        : busqueda || estadoFiltro
                        ? "Sin resultados para los filtros aplicados."
                        : "No hay lecturas registradas aún."}
                    </td>
                  </tr>
                ) : (
                  lecturasFiltradas.map((l) => (
                    <tr
                      key={l.id}
                      className={`border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] ${
                        l.isLocal ? "bg-amber-50/40 dark:bg-amber-950/10" : ""
                      }`}
                    >
                      {/* Medidor / Titular */}
                      <td className="px-4 py-3">
                        <span className="block font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {l.numero_serie}
                          {l.isLocal && (
                            <span className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-normal text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                              local
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {l.socio_nombre}
                        </span>
                      </td>

                      {/* Ant. */}
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                        <span className="text-xs">{fmtConsumo(l.lectura_anterior)}</span>
                      </td>

                      {/* Act. */}
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        <span className="text-xs">{fmtConsumo(l.lectura_actual)}</span>
                      </td>

                      {/* Consumo */}
                      <td className="px-4 py-3">
                        <span className="font-semibold text-[var(--color-primary)] dark:text-blue-400">
                          {fmtConsumo(l.consumo)}
                        </span>
                        <span className="ml-0.5 text-xs text-slate-400">m³</span>
                      </td>

                      {/* Fecha / Hora */}
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {fmtFechaHora(l.fecha_hora)}
                      </td>

                      {/* Estado */}
                      <td className="px-4 py-3">
                        <EstadoBadge estado={l.estado} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          {lecturasFiltradas.length > 0 && (
            <div className="border-t border-[var(--panel-border)] px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500">
              {lecturasFiltradas.length === lecturasMerged.length
                ? `${lecturasMerged.length} lectura${lecturasMerged.length !== 1 ? "s" : ""} en total`
                : `${lecturasFiltradas.length} de ${lecturasMerged.length} lecturas`}
              {locales.length > 0 && (
                <span className="ml-3 text-amber-500 dark:text-amber-400">
                  · {locales.length} local{locales.length !== 1 ? "es" : ""}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      <TomarLecturaModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSuccess}
      />
    </>
  );
}
