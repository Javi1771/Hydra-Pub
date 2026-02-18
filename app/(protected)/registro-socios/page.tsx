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
    <div className="p-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Registro de Socios
          </h1>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            Gestión y registro de socios del sistema
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          Registrar socio
        </Button>
      </div>

      {/* Stats cards */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Total socios
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Registrados este mes
          </p>
          <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {stats.esteMes}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <label className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Buscar socio
        </label>
        <Input
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Nombre, apellido, CURP o folio..."
        />

        {searching && (
          <p className="mt-3 text-xs text-zinc-400">Buscando...</p>
        )}
        {hasSearched && results.length === 0 && !searching && (
          <p className="mt-3 text-xs text-zinc-400">No se encontraron resultados</p>
        )}

        {results.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/50">
                  <th className="px-4 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">Folio</th>
                  <th className="px-4 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">Nombre</th>
                  <th className="px-4 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">CURP</th>
                  <th className="px-4 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">Teléfono</th>
                </tr>
              </thead>
              <tbody>
                {results.map((socio) => (
                  <tr
                    key={socio.id}
                    className="border-b border-zinc-100 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50"
                  >
                    <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-50">
                      {socio.folio}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">
                      {socio.nombre} {socio.apellidos}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-300">
                      {socio.curp}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-500 dark:text-zinc-400">
                      {socio.telefono}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      <RegistroSocioModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
