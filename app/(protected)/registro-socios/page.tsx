"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useData } from "@/lib/use-data";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  obtenerEstadisticasSocios,
  buscarSocios,
  type SocioBusqueda,
} from "./actions";
import RegistroSocioModal from "./registro-socio-modal";

export default function RegistroSociosPage() {
  const { data: stats, reload: reloadStats } = useData(
    obtenerEstadisticasSocios,
    { total: 0, esteMes: 0 },
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [, startSearch] = useTransition();

  // Search
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SocioBusqueda[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      startSearch(async () => {
        const r = await buscarSocios(value);
        setResults(r);
        setSearching(false);
        setHasSearched(true);
      });
    }, 300);
  }, []);

  return (
    <>
      {/* ── Header sticky ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 sm:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">group</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Registro</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Registro de Socios
          </h2>
        </div>

        <div className="shrink-0">
          <Button onClick={() => setModalOpen(true)}>
            Registrar socio
          </Button>
        </div>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-blue-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-blue-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-blue-500/15 dark:bg-blue-500/20 rounded-full blur-[40px] group-hover:bg-blue-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-blue-50 dark:bg-blue-500/15 rounded-xl border border-blue-200/60 dark:border-blue-500/25">
                <span className="material-symbols-outlined text-[20px] text-blue-600 dark:text-blue-400">group</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Total socios</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{stats.total}</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-cyan-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-cyan-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-cyan-500/15 dark:bg-cyan-500/20 rounded-full blur-[40px] group-hover:bg-cyan-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-cyan-50 dark:bg-cyan-500/15 rounded-xl border border-cyan-200/60 dark:border-cyan-500/25">
                <span className="material-symbols-outlined text-[20px] text-cyan-600 dark:text-cyan-400">person_add</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Este mes</p>
              <p className="text-3xl font-bold text-[var(--color-primary)] dark:text-blue-400">{stats.esteMes}</p>
            </div>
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
            <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--panel-border)]">
              <table className="w-full text-left text-sm min-w-[480px]">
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
        onSuccess={reloadStats}
      />
    </>
  );
}
