'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { EstadoAsistencia } from '@/types/asambleas';
import {
  obtenerDetalleAsamblea,
  iniciarAsamblea,
  registrarAsistencia,
  enviarNotificaciones,
  cerrarAsamblea,
  buscarSocioPorTexto,
} from './actions';
import { ESTADO_ASAMBLEA_COLORS, ESTADO_ASAMBLEA_LABELS } from '@/types/asambleas';

// Importación dinámica del escáner QR (solo cliente)
import dynamic from 'next/dynamic';
const Html5QrcodeScanner = dynamic(
  () => import('./qr-scanner').then(m => m.QrScanner),
  { ssr: false, loading: () => <div className="text-sm text-gray-400 text-center py-4">Cargando escáner...</div> }
);

interface AsistenciaItem {
  id: string;
  citizen_id: string;
  estado: EstadoAsistencia;
  hora_registro: string | null;
  citizen?: { nombre: string; apellidos: string; folio: string; email: string | null };
}

interface Props {
  asambleaId: string | null;
  onClose: () => void;
  onSuccess: () => void;
}

type Vista = 'info' | 'checkin' | 'resumen';

export function DetalleAsambleaModal({ asambleaId, onClose, onSuccess }: Props) {
  const [detalle, setDetalle] = useState<Awaited<ReturnType<typeof obtenerDetalleAsamblea>>>(null);
  const [loading, setLoading] = useState(true);
  const [vista, setVista] = useState<Vista>('info');
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; msg: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ id: string; nombre: string; apellidos: string; folio: string }[]>([]);
  const [searchingManual, setSearchingManual] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const supabase = createClient();

  function showFeedback(type: 'ok' | 'warn' | 'err', msg: string) {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setFeedback({ type, msg });
    feedbackTimer.current = setTimeout(() => setFeedback(null), 3000);
  }

  async function cargar() {
    if (!asambleaId) return;
    setLoading(true);
    const d = await obtenerDetalleAsamblea(asambleaId);
    setDetalle(d);
    setLoading(false);
  }

  useEffect(() => {
    if (!asambleaId) return;
    cargar();
  }, [asambleaId]);

  // Supabase Realtime para quórum en tiempo real
  useEffect(() => {
    if (!asambleaId || vista !== 'checkin') return;

    const channel = supabase
      .channel(`asistencia-${asambleaId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'asistencia_asamblea',
        filter: `asamblea_id=eq.${asambleaId}`,
      }, () => { cargar(); })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [asambleaId, vista]);

  // Búsqueda manual con debounce
  useEffect(() => {
    if (!searchQuery || searchQuery.length < 2) { setSearchResults([]); return; }
    const timer = setTimeout(async () => {
      setSearchingManual(true);
      const results = await buscarSocioPorTexto(searchQuery);
      setSearchResults(results);
      setSearchingManual(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleRegistrar(citizenId: string) {
    if (!asambleaId) return;
    startTransition(async () => {
      const result = await registrarAsistencia(asambleaId, citizenId);
      if (result.error === 'ya_registrado') {
        showFeedback('warn', `${result.socio?.nombre} ${result.socio?.apellidos} ya está registrado`);
      } else if (result.success && result.socio) {
        showFeedback('ok', `✓ ${result.socio.nombre} ${result.socio.apellidos}`);
        await cargar();
      } else {
        showFeedback('err', result.error ?? 'Error al registrar');
      }
      setSearchQuery('');
      setSearchResults([]);
    });
  }

  function handleQrScan(citizenId: string) {
    handleRegistrar(citizenId);
  }

  if (!asambleaId) return null;

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center"
        style={{ background: 'rgba(0,0,0,0.55)' }}>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-gray-600 dark:text-slate-300 text-sm">Cargando...</span>
        </div>
      </div>
    );
  }

  if (!detalle) return null;

  const { asamblea, asistencia, presentes, ausentes, total } = detalle;
  const porcentaje = total > 0 ? Math.round((presentes / total) * 100) : 0;
  const estadoColor = ESTADO_ASAMBLEA_COLORS[asamblea.estado as keyof typeof ESTADO_ASAMBLEA_COLORS] ?? '';
  const estadoLabel = ESTADO_ASAMBLEA_LABELS[asamblea.estado as keyof typeof ESTADO_ASAMBLEA_LABELS] ?? asamblea.estado;

  const fechaLegible = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(asamblea.fecha_hora));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl
        border border-gray-100 dark:border-slate-700 flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5
          border-b border-gray-100 dark:border-slate-700 shrink-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${estadoColor}`}>
                {estadoLabel}
              </span>
              {asamblea.notificados && (
                <span className="text-xs text-green-600 dark:text-green-400">
                  ✉ Notificados
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white truncate">
              {asamblea.titulo}
            </h2>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
              {fechaLegible} · {asamblea.lugar}
            </p>
          </div>
          <button onClick={onClose}
            className="ml-4 w-8 h-8 flex items-center justify-center rounded-lg
              text-gray-400 hover:text-gray-600 hover:bg-gray-100
              dark:hover:text-white dark:hover:bg-slate-700 transition-colors shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tabs (solo cuando hay socios) */}
        {total > 0 && (asamblea.estado === 'en_curso' || asamblea.estado === 'cerrada') && (
          <div className="flex gap-1 px-6 pt-4 shrink-0">
            {(['info', 'checkin', 'resumen'] as Vista[]).map(v => (
              <button key={v} onClick={() => setVista(v)}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  vista === v
                    ? 'bg-cyan-600 text-white'
                    : 'text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-800'
                }`}>
                {v === 'info' ? 'Info' : v === 'checkin' ? 'Check-in' : 'Resumen'}
              </button>
            ))}
          </div>
        )}

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* ── Vista INFO ── programada / cancelada siempre; en_curso+cerrada cuando tab=info */}
          {(asamblea.estado === 'programada' || asamblea.estado === 'cancelada' || vista === 'info') &&
           vista !== 'checkin' && vista !== 'resumen' && (
            <div className="space-y-4">

              {/* Orden del día */}
              {asamblea.descripcion && (
                <div className="rounded-xl border border-gray-100 dark:border-slate-700
                  bg-gray-50 dark:bg-slate-800 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                    dark:text-slate-500 mb-2">
                    Orden del día
                  </p>
                  <p className="text-sm text-gray-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {asamblea.descripcion}
                  </p>
                </div>
              )}

              {/* Stats convocatoria */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-gray-100 dark:border-slate-700
                  bg-gray-50 dark:bg-slate-800 px-5 py-4 flex flex-col items-center text-center gap-1">
                  <span className="text-xl">👥</span>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">{total}</p>
                  <p className="text-xs text-gray-400 dark:text-slate-500">Socios convocados</p>
                </div>
                <div className="rounded-xl border border-gray-100 dark:border-slate-700
                  bg-gray-50 dark:bg-slate-800 px-5 py-4 flex flex-col items-center text-center gap-1">
                  <span className="text-xl">💸</span>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    ${Number(asamblea.monto_multa).toFixed(2)}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-slate-500">Multa por inasistencia</p>
                </div>
              </div>

              {/* Acciones — solo programada */}
              {asamblea.estado === 'programada' && (
                <div className="space-y-3 pt-1">
                  <button
                    disabled={isPending}
                    onClick={() => startTransition(async () => {
                      const r = await enviarNotificaciones(asamblea.id);
                      if (r.success) {
                        const msg = `✓ Enviados: ${r.enviados}${r.sinEmail ? ` · Sin email: ${r.sinEmail}` : ''}${r.errores ? ` · Errores: ${r.errores}` : ''}`;
                        showFeedback(r.errores ? 'warn' : 'ok', msg);
                        await cargar();
                      } else {
                        showFeedback('err', r.error ?? 'Error al enviar');
                      }
                    })}
                    className="w-full py-3 rounded-xl text-sm font-semibold border-2
                      border-cyan-500 text-cyan-600 dark:text-cyan-400
                      hover:bg-cyan-50 dark:hover:bg-cyan-900/20 transition-colors
                      disabled:opacity-50">
                    {isPending ? 'Enviando...' : `📧 Enviar notificaciones con QR (${total} socios)`}
                  </button>
                  <button
                    disabled={isPending}
                    onClick={() => startTransition(async () => {
                      const r = await iniciarAsamblea(asamblea.id);
                      if (r.success) { await cargar(); setVista('checkin'); onSuccess(); }
                      else showFeedback('err', r.error ?? 'Error');
                    })}
                    className="w-full py-3 rounded-xl text-sm font-bold text-white
                      disabled:opacity-50 transition-all"
                    style={{ background: 'linear-gradient(135deg,#0A4F6F,#1592AB)' }}>
                    {isPending ? 'Iniciando...' : '▶ Iniciar Asamblea'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── Vista CHECK-IN ── */}
          {vista === 'checkin' && asamblea.estado === 'en_curso' && (
            <div className="space-y-4">

              {/* Barra de quórum */}
              <div className="rounded-xl border border-gray-100 dark:border-slate-700
                bg-gray-50 dark:bg-slate-800 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-gray-700 dark:text-slate-300">Quórum</span>
                  <span className="text-sm font-bold text-cyan-600 dark:text-cyan-400">
                    {presentes} / {total} ({porcentaje}%)
                  </span>
                </div>
                <div className="w-full h-3 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${porcentaje}%`,
                      background: porcentaje >= 50
                        ? 'linear-gradient(90deg,#0A4F6F,#1592AB)'
                        : 'linear-gradient(90deg,#f59e0b,#f97316)',
                    }} />
                </div>
                <p className="text-xs text-gray-400 mt-1.5">
                  {porcentaje >= 50 ? '✓ Quórum alcanzado' : 'Esperando quórum (50%)'}
                </p>
              </div>

              {/* Feedback toast */}
              {feedback && (
                <div className={`rounded-xl px-4 py-3 text-sm font-medium ${
                  feedback.type === 'ok'   ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' :
                  feedback.type === 'warn' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400' :
                                             'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400'
                }`}>
                  {feedback.msg}
                </div>
              )}

              {/* Escáner QR */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  Escanear QR del socio
                </p>
                <Html5QrcodeScanner onScan={handleQrScan} />
              </div>

              {/* Búsqueda manual */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  O buscar por nombre / folio
                </p>
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Nombre, apellidos o folio..."
                    className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                      bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                      text-gray-900 dark:text-white placeholder-gray-400
                      focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20" />
                  {searchingManual && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="w-4 h-4 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>
                {searchResults.length > 0 && (
                  <div className="mt-1 border border-gray-200 dark:border-slate-600 rounded-xl overflow-hidden">
                    {searchResults.map(s => (
                      <button key={s.id} onClick={() => handleRegistrar(s.id)}
                        className="w-full px-4 py-3 text-left hover:bg-cyan-50 dark:hover:bg-slate-700
                          flex items-center justify-between border-b last:border-0
                          border-gray-100 dark:border-slate-700 transition-colors">
                        <div>
                          <p className="text-sm font-medium text-gray-800 dark:text-white">
                            {s.nombre} {s.apellidos}
                          </p>
                          <p className="text-xs text-gray-400">{s.folio}</p>
                        </div>
                        <span className="text-xs text-cyan-600 dark:text-cyan-400 font-semibold shrink-0 ml-3">
                          Registrar →
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Últimos registros */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  Últimos registros
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {asistencia.filter(a => a.estado === 'presente').slice(0, 10).map(a => (
                    <div key={a.id}
                      className="flex items-center justify-between
                        bg-green-50 dark:bg-green-900/10 rounded-lg px-3 py-2">
                      <span className="text-sm text-gray-800 dark:text-white">
                        {a.citizen?.nombre} {a.citizen?.apellidos}
                      </span>
                      {a.hora_registro && (
                        <span className="text-xs text-gray-400 shrink-0 ml-3">
                          {new Date(a.hora_registro).toLocaleTimeString('es-MX', {
                            hour: '2-digit', minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                  ))}
                  {asistencia.filter(a => a.estado === 'presente').length === 0 && (
                    <p className="text-xs text-gray-400 text-center py-4">Aún no hay registros</p>
                  )}
                </div>
              </div>

              {/* Cerrar asamblea */}
              <button
                disabled={isPending}
                onClick={() => startTransition(async () => {
                  const r = await cerrarAsamblea(asamblea.id);
                  if (r.success) {
                    showFeedback('ok', `Asamblea cerrada. Multas generadas: ${r.multasGeneradas}`);
                    await cargar();
                    setVista('resumen');
                    onSuccess();
                  } else {
                    showFeedback('err', r.error ?? 'Error al cerrar');
                  }
                })}
                className="w-full py-3 rounded-xl text-sm font-bold border-2
                  border-red-400 text-red-600 dark:text-red-400
                  hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50">
                {isPending ? 'Cerrando...' : '🔒 Cerrar Asamblea y Generar Multas'}
              </button>
            </div>
          )}

          {/* ── Vista RESUMEN ── */}
          {vista === 'resumen' && (
            <div className="space-y-4">

              {/* Stats 3 columnas */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Presentes', value: presentes, icon: '✅',
                    num: 'text-green-600 dark:text-green-400',
                    bg: 'bg-green-50 dark:bg-green-900/10 border-green-100 dark:border-green-900/30' },
                  { label: 'Ausentes', value: ausentes, icon: '❌',
                    num: 'text-red-500 dark:text-red-400',
                    bg: 'bg-red-50 dark:bg-red-900/10 border-red-100 dark:border-red-900/30' },
                  { label: 'Total', value: total, icon: '👥',
                    num: 'text-gray-800 dark:text-white',
                    bg: 'bg-gray-50 dark:bg-slate-800 border-gray-100 dark:border-slate-700' },
                ].map(s => (
                  <div key={s.label}
                    className={`rounded-xl border ${s.bg} px-3 py-4 flex flex-col items-center text-center gap-1`}>
                    <span className="text-base">{s.icon}</span>
                    <p className={`text-2xl font-bold ${s.num}`}>{s.value}</p>
                    <p className="text-[10px] text-gray-400 dark:text-slate-500 font-medium">{s.label}</p>
                  </div>
                ))}
              </div>

              {/* Barra de asistencia */}
              <div className="rounded-xl border border-gray-100 dark:border-slate-700
                bg-gray-50 dark:bg-slate-800 px-5 py-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-gray-700 dark:text-slate-300">
                    Asistencia
                  </span>
                  <span className={`text-sm font-bold ${
                    porcentaje >= 50
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-500 dark:text-red-400'
                  }`}>
                    {porcentaje}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all"
                    style={{
                      width: `${porcentaje}%`,
                      background: porcentaje >= 50
                        ? 'linear-gradient(90deg,#16a34a,#22c55e)'
                        : 'linear-gradient(90deg,#dc2626,#f87171)',
                    }} />
                </div>
                <p className="text-xs text-gray-400 mt-2">
                  {presentes} de {total} socios asistieron ·{' '}
                  {porcentaje >= 50 ? '✓ Quórum alcanzado' : 'Sin quórum'}
                </p>
              </div>

              {/* Lista de asistencia */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  Lista de asistencia
                </p>
                <div className="rounded-xl border border-gray-100 dark:border-slate-700 overflow-hidden">
                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-700">
                    {asistencia.map(a => (
                      <div key={a.id}
                        className="flex items-center justify-between px-4 py-3
                          bg-white dark:bg-slate-800/60
                          hover:bg-gray-50 dark:hover:bg-slate-700/40 transition-colors">
                        <div className="min-w-0 flex-1 mr-3">
                          <p className="text-sm font-medium text-gray-800 dark:text-white truncate">
                            {a.citizen?.nombre} {a.citizen?.apellidos}
                          </p>
                          <p className="text-xs text-gray-400 dark:text-slate-500">{a.citizen?.folio}</p>
                        </div>
                        <span className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${
                          a.estado === 'presente'
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                            : a.estado === 'justificado'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                            : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                        }`}>
                          {a.estado === 'presente' ? 'Presente' : a.estado === 'justificado' ? 'Justificado' : 'Ausente'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-slate-700 shrink-0">
          <button onClick={onClose}
            className="w-full py-2.5 rounded-xl text-sm font-medium
              text-gray-600 dark:text-slate-300
              border border-gray-200 dark:border-slate-600
              hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
