"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  obtenerEstadisticasSocios,
  buscarSocios,
  type EstadisticasSocios,
  type SocioBusqueda,
} from "./actions";
import RegistroSocioModal from "./registro-socio-modal";

export default function RegistroSociosPage() {
  const [stats, setStats] = useState<EstadisticasSocios>({ total: 0, esteMes: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const [isLoading, startTransition] = useTransition();

  // Search
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SocioBusqueda[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadStats = useCallback(() => {
    startTransition(async () => {
      const s = await obtenerEstadisticasSocios();
      setStats(s);
    });
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleSearch = useCallback((value: string) => {
    setQuery(value);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (value.trim().length < 2) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setSearching(true);
    searchTimeout.current = setTimeout(() => {
      startTransition(async () => {
        const r = await buscarSocios(value);
        setResults(r);
        setSearching(false);
        setHasSearched(true);
      });
    }, 300);
  }, []);

  const handleSuccess = useCallback(() => {
    loadStats();
  }, [loadStats]);

  return (
    <>
      {/* ── Header sticky ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">group</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Registro</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Registro de Socios
          </h2>
        </div>

        <Button onClick={() => setModalOpen(true)} isLoading={isLoading}>
          Registrar socio
        </Button>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-8 space-y-6">

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-blue-500/8 dark:bg-blue-500/12 rounded-full blur-[40px] group-hover:bg-blue-500/15 transition-all duration-500" />
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 relative z-10">
              Total socios
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white relative z-10">
              {stats.total}
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-cyan-500/8 dark:bg-cyan-500/12 rounded-full blur-[40px] group-hover:bg-cyan-500/15 transition-all duration-500" />
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 relative z-10">
              Registrados este mes
            </p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-primary)] dark:text-blue-400 relative z-10">
              {stats.esteMes}
            </p>
          </div>
        </div>

        {/* Búsqueda */}
        <div className="glass-panel rounded-xl p-5">
          <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Buscar socio
          </label>
          <Input
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Nombre, apellido, CURP o folio..."
          />

          {searching && (
            <p className="mt-3 text-xs text-slate-400">Buscando...</p>
          )}
          {hasSearched && results.length === 0 && !searching && (
            <p className="mt-3 text-xs text-slate-400">No se encontraron resultados</p>
          )}

          {results.length > 0 && (
            <div className="mt-4 overflow-hidden rounded-lg border border-[var(--panel-border)]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                    <th className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Folio</th>
                    <th className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Nombre</th>
                    <th className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">CURP</th>
                    <th className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Teléfono</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((socio) => (
                    <tr
                      key={socio.id}
                      className="border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                        {socio.folio}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        {socio.nombre} {socio.apellidos}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {socio.curp}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                        {socio.telefono}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      <RegistroSocioModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSuccess}
      />
    </>
  );
}
