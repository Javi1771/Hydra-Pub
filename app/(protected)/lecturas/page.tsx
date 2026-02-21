"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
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
    sincronizado: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
    pendiente:    "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
    error:        "bg-red-100  text-red-700  dark:bg-red-900  dark:text-red-300",
  };
  const labels: Record<string, string> = {
    sincronizado: "Sincronizado",
    pendiente:    "Pendiente",
    error:        "Error",
  };
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${map[estado] ?? "bg-zinc-100 text-zinc-600"}`}>
      {labels[estado] ?? estado}
    </span>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function LecturasPage() {
  // ── Estado online/offline ──
  const [isOnline, setIsOnline] = useState(true);

  // ── Datos remotos (Supabase) ──
  const [lecturas,  setLecturas]  = useState<LecturaConMedidor[]>([]);
  const [stats,     setStats]     = useState<EstadisticasLecturas>({
    consumo_promedio: 0,
    consumo_total:    0,
    lecturas_hoy:     0,
    total_medidores_activos: 0,
  });

  // ── Datos locales (IndexedDB) ──
  const [locales, setLocales] = useState<LecturaLocal[]>([]);

  // ── UI ──
  const [isLoading,     startTransition]    = useTransition();
  const [sincronizando, setSincronizando]   = useState(false);
  const [modalOpen,     setModalOpen]       = useState(false);
  const [busqueda,      setBusqueda]        = useState("");
  const [estadoFiltro,  setEstadoFiltro]    = useState("");

  // ─── Online/offline listeners ─────────────────────────────────────────────
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline  = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online",  onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online",  onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // ─── Cargar datos remotos ─────────────────────────────────────────────────
  const loadRemote = useCallback(() => {
    startTransition(async () => {
      const [l, s] = await Promise.all([
        obtenerLecturasRecientes(50),
        obtenerEstadisticasLecturas(),
      ]);
      setLecturas(l);
      setStats(s);
    });
  }, []);

  // ─── Cargar datos locales ─────────────────────────────────────────────────
  const loadLocal = useCallback(async () => {
    const all = await getAllLecturasLocales();
    setLocales(all);
  }, []);

  useEffect(() => {
    loadRemote();
    loadLocal();
  }, [loadRemote, loadLocal]);

  // ─── Datos derivados ──────────────────────────────────────────────────────

  const errores   = useMemo(() => locales.filter((l) => l.estado === "error"),    [locales]);
  const pendientes = useMemo(() => locales.filter((l) => l.estado === "pendiente"), [locales]);

  /** Tabla unificada: local (top) + remota, orden desc por fecha */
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

  /** Estadísticas combinadas (supabase + local pendiente del mes) */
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
      consumo_promedio:        stats.consumo_promedio, // approx (sync only)
      lecturas_hoy:            stats.lecturas_hoy + localHoy.length,
      total_medidores_activos: stats.total_medidores_activos,
    };
  }, [stats, locales]);

  /** Tabla filtrada por búsqueda y estado */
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

  // ─── Sincronizar todos ────────────────────────────────────────────────────
  async function handleSincronizar() {
    if (!isOnline) return;
    setSincronizando(true);

    const pend = await getLecturasByEstado("pendiente");
    const supabase = createClient();

    for (const lec of pend) {
      try {
        let fotoUrl: string | null = null;

        // Subir foto si existe en base64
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

        const result = await sincronizarLectura({
          ...lec,
          foto_url: fotoUrl,
        });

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
    loadRemote();
  }

  function handleSuccess() {
    loadLocal();
    loadRemote();
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="p-6 md:p-8">
      {/* ── Header ── */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Lecturas de Medidor
          </h1>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                isOnline ? "bg-green-500" : "bg-amber-500"
              }`}
            />
            <p className="text-sm text-zinc-500">
              {isOnline ? "Conectado — los registros se sincronizan automáticamente" : "Sin conexión — las lecturas se guardan localmente"}
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          {/* Sincronizar */}
          {pendientes.length > 0 && (
            <Button
              variant="outline"
              onClick={handleSincronizar}
              isLoading={sincronizando}
              disabled={!isOnline || sincronizando}
            >
              <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              Sincronizar ({pendientes.length})
            </Button>
          )}
          {/* Tomar lectura */}
          <Button onClick={() => setModalOpen(true)} isLoading={isLoading}>
            <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Tomar Lectura
          </Button>
        </div>
      </div>

      {/* ── Cards de alerta (errores + pendientes) ── */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        {/* Card errores */}
        <div
          className={`rounded-xl border p-5 ${
            errores.length > 0
              ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30"
              : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                errores.length > 0
                  ? "bg-red-100 dark:bg-red-900"
                  : "bg-zinc-100 dark:bg-zinc-800"
              }`}
            >
              <svg
                className={`h-5 w-5 ${errores.length > 0 ? "text-red-600" : "text-zinc-400"}`}
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </span>
            <div className="flex-1">
              <p className={`font-semibold ${errores.length > 0 ? "text-red-700 dark:text-red-400" : "text-zinc-700 dark:text-zinc-300"}`}>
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
                    <li className="text-xs text-red-400">
                      y {errores.length - 3} más...
                    </li>
                  )}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-zinc-400">Todos los registros se han sincronizado correctamente.</p>
              )}
            </div>
          </div>
        </div>

        {/* Card pendientes */}
        <div
          className={`rounded-xl border p-5 ${
            pendientes.length > 0
              ? "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
              : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                pendientes.length > 0
                  ? "bg-amber-100 dark:bg-amber-900"
                  : "bg-zinc-100 dark:bg-zinc-800"
              }`}
            >
              <svg
                className={`h-5 w-5 ${pendientes.length > 0 ? "text-amber-600" : "text-zinc-400"}`}
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
            <div className="flex-1">
              <p className={`font-semibold ${pendientes.length > 0 ? "text-amber-700 dark:text-amber-400" : "text-zinc-700 dark:text-zinc-300"}`}>
                {pendientes.length > 0
                  ? `${pendientes.length} registro${pendientes.length !== 1 ? "s" : ""} pendiente${pendientes.length !== 1 ? "s" : ""} de subir`
                  : "Sin registros pendientes"}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {pendientes.length > 0
                  ? "Guardados localmente. Usa «Sincronizar» cuando tengas señal."
                  : "Todo está sincronizado con el servidor."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Stats (consumo promedio, total, lecturas hoy / total medidores) ── */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Consumo promedio (mes)
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            {fmtConsumo(statsDisplay.consumo_promedio)}{" "}
            <span className="text-sm font-normal text-zinc-400">m³</span>
          </p>
          <p className="mt-1 text-xs text-zinc-400">Por registro sincronizado</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Consumo total (mes)
          </p>
          <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {fmtConsumo(statsDisplay.consumo_total)}{" "}
            <span className="text-sm font-normal text-zinc-400">m³</span>
          </p>
          <p className="mt-1 text-xs text-zinc-400">Incluye pendientes locales</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Lecturas hoy
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            {statsDisplay.lecturas_hoy}
            <span className="text-base font-normal text-zinc-400">
              {" "}/ {statsDisplay.total_medidores_activos}
            </span>
          </p>
          <p className="mt-1 text-xs text-zinc-400">vs. medidores activos registrados</p>
        </div>
      </div>

      {/* ── Filtros de tabla ── */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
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
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:w-44"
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
            className="text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* ── Tabla de lecturas ── */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Medidor / Titular</th>
                <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Ant.</th>
                <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Act.</th>
                <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Consumo</th>
                <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Fecha / Hora</th>
                <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Estado</th>
              </tr>
            </thead>
            <tbody>
              {lecturasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-zinc-400">
                    {isLoading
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
                    className={`border-b border-zinc-100 transition-colors last:border-0 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50 ${
                      l.isLocal ? "bg-amber-50/50 dark:bg-amber-950/10" : ""
                    }`}
                  >
                    {/* Medidor / Titular */}
                    <td className="px-4 py-3">
                      <span className="block font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                        {l.numero_serie}
                        {l.isLocal && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 text-xs font-normal text-amber-700 dark:bg-amber-900 dark:text-amber-300">
                            local
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                        {l.socio_nombre}
                      </span>
                    </td>

                    {/* Ant. */}
                    <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400">
                      <span className="text-xs">{fmtConsumo(l.lectura_anterior)}</span>
                    </td>

                    {/* Act. */}
                    <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-50">
                      <span className="text-xs">{fmtConsumo(l.lectura_actual)}</span>
                    </td>

                    {/* Consumo */}
                    <td className="px-4 py-3">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        {fmtConsumo(l.consumo)}
                      </span>
                      <span className="ml-0.5 text-xs text-zinc-400">m³</span>
                    </td>

                    {/* Fecha / Hora */}
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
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
          <div className="border-t border-zinc-100 px-4 py-2.5 text-xs text-zinc-400 dark:border-zinc-800">
            {lecturasFiltradas.length === lecturasMerged.length
              ? `${lecturasMerged.length} lectura${lecturasMerged.length !== 1 ? "s" : ""} en total`
              : `${lecturasFiltradas.length} de ${lecturasMerged.length} lecturas`}
            {locales.length > 0 && (
              <span className="ml-3 text-amber-500">
                · {locales.length} local{locales.length !== 1 ? "es" : ""}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Modal ── */}
      <TomarLecturaModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
