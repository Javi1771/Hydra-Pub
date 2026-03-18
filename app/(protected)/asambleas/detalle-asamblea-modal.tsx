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
import { ESTADO_ASAMBLEA_LABELS } from '@/types/asambleas';

import dynamic from 'next/dynamic';
const Html5QrcodeScanner = dynamic(
  () => import('./qr-scanner').then(m => m.QrScanner),
  { ssr: false, loading: () => (
    <div className="flex items-center justify-center gap-2 py-6 text-sm text-gray-400">
      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
      Cargando escáner...
    </div>
  )}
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

const ESTADO_BADGE: Record<string, string> = {
  programada: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:ring-sky-800',
  en_curso:   'bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-800',
  cerrada:    'bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600',
  cancelada:  'bg-red-50 text-red-600 ring-1 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800',
};

const ESTADO_STRIPE: Record<string, string> = {
  programada: 'from-sky-400 to-sky-500',
  en_curso:   'from-amber-400 to-orange-400',
  cerrada:    'from-slate-300 to-slate-400',
  cancelada:  'from-red-400 to-red-500',
};

export function DetalleAsambleaModal({ asambleaId, onClose, onSuccess }: Props) {
  const [detalle, setDetalle] = useState<Awaited<ReturnType<typeof obtenerDetalleAsamblea>>>(null);
  const [loading, setLoading]   = useState(true);
  const [vista, setVista]       = useState<Vista>('info');
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; msg: string } | null>(null);
  const [searchQuery, setSearchQuery]   = useState('');
  const [searchResults, setSearchResults] = useState<{ id: string; nombre: string; apellidos: string; folio: string }[]>([]);
  const [searchingManual, setSearchingManual] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const supabase = createClient();

  function showFeedback(type: 'ok' | 'warn' | 'err', msg: string) {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setFeedback({ type, msg });
    feedbackTimer.current = setTimeout(() => setFeedback(null), 3500);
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

  useEffect(() => {
    if (!asambleaId || vista !== 'checkin') return;
    const channel = supabase
      .channel(`asistencia-${asambleaId}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public',
        table: 'asistencia_asamblea',
        filter: `asamblea_id=eq.${asambleaId}`,
      }, () => { cargar(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [asambleaId, vista]);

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
        showFeedback('ok', `Asistencia registrada: ${result.socio.nombre} ${result.socio.apellidos}`);
        await cargar();
      } else {
        showFeedback('err', result.error ?? 'Error al registrar');
      }
      setSearchQuery('');
      setSearchResults([]);
    });
  }

  if (!asambleaId) return null;

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center"
        style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}>
        <div className="bg-white dark:bg-slate-900 rounded-2xl px-10 py-8 flex items-center gap-3
          border border-gray-100 dark:border-slate-700 shadow-2xl">
          <svg className="w-5 h-5 animate-spin text-sky-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm text-gray-600 dark:text-slate-300">Cargando asamblea...</span>
        </div>
      </div>
    );
  }

  if (!detalle) return null;

  const { asamblea, asistencia, presentes, ausentes, total } = detalle;
  const porcentaje  = total > 0 ? Math.round((presentes / total) * 100) : 0;
  const estadoLabel = ESTADO_ASAMBLEA_LABELS[asamblea.estado as keyof typeof ESTADO_ASAMBLEA_LABELS] ?? asamblea.estado;
  const estadoBadge = ESTADO_BADGE[asamblea.estado] ?? ESTADO_BADGE.cancelada;
  const estadoStripe = ESTADO_STRIPE[asamblea.estado] ?? ESTADO_STRIPE.cancelada;

  const fechaLegible = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(asamblea.fecha_hora));

  const showTabs = total > 0 && (asamblea.estado === 'en_curso' || asamblea.estado === 'cerrada');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl
        border border-gray-100 dark:border-slate-700 flex flex-col max-h-[92vh] overflow-hidden">

        {/* Stripe de estado (top accent) */}
        <div className={`h-1 w-full bg-gradient-to-r ${estadoStripe} shrink-0`} />

        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5
          border-b border-gray-100 dark:border-slate-700 shrink-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${estadoBadge}`}>
                {estadoLabel}
              </span>
              {asamblea.notificados && (
                <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  Notificados
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white truncate leading-tight">
              {asamblea.titulo}
            </h2>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <span className="text-xs text-gray-400 dark:text-slate-500 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                {fechaLegible}
              </span>
              <span className="text-xs text-gray-400 dark:text-slate-500 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {asamblea.lugar}
              </span>
            </div>
          </div>
          <button onClick={onClose}
            className="ml-4 w-8 h-8 flex items-center justify-center rounded-lg shrink-0
              text-gray-400 hover:text-gray-600 hover:bg-gray-100
              dark:hover:text-white dark:hover:bg-slate-700 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        {showTabs && (
          <div className="flex gap-1 px-6 pt-4 pb-0 shrink-0">
            {(['info', 'checkin', 'resumen'] as Vista[]).map(v => {
              const labels: Record<Vista, string> = { info: 'Información', checkin: 'Check-in', resumen: 'Resumen' };
              return (
                <button key={v} onClick={() => setVista(v)}
                  className={`px-4 py-2 rounded-t-lg text-sm font-medium transition-all border-b-2 ${
                    vista === v
                      ? 'text-sky-600 dark:text-sky-400 border-sky-500 bg-sky-50/50 dark:bg-sky-900/10'
                      : 'text-gray-500 dark:text-slate-400 border-transparent hover:text-gray-700 dark:hover:text-slate-300'
                  }`}>
                  {labels[v]}
                </button>
              );
            })}
          </div>
        )}

        {/* Separador bajo tabs o header */}
        {showTabs && <div className="border-b border-gray-100 dark:border-slate-700 shrink-0" />}

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* ── Vista INFO ── */}
          {(asamblea.estado === 'programada' || asamblea.estado === 'cancelada' || vista === 'info') &&
           vista !== 'checkin' && vista !== 'resumen' && (
            <div className="space-y-4">

              {asamblea.descripcion && (
                <div className="rounded-xl border border-gray-100 dark:border-slate-700
                  bg-gray-50 dark:bg-slate-800/60 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                    dark:text-slate-500 mb-2">
                    Orden del día
                  </p>
                  <p className="text-sm text-gray-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {asamblea.descripcion}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-gray-100 dark:border-slate-700
                  bg-gray-50 dark:bg-slate-800/60 px-5 py-4 flex flex-col items-center text-center gap-1.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-900/20 flex items-center justify-center">
                    <svg className="w-4.5 h-4.5 text-sky-500 w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
                    </svg>
                  </div>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">{total}</p>
                  <p className="text-xs text-gray-400 dark:text-slate-500">Socios convocados</p>
                </div>
                <div className="rounded-xl border border-gray-100 dark:border-slate-700
                  bg-gray-50 dark:bg-slate-800/60 px-5 py-4 flex flex-col items-center text-center gap-1.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
                    <svg className="w-5 h-5 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    ${Number(asamblea.monto_multa).toFixed(2)}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-slate-500">Multa por inasistencia</p>
                </div>
              </div>

              {/* Acciones — solo programada */}
              {asamblea.estado === 'programada' && (
                <div className="space-y-2.5 pt-1">
                  <button disabled={isPending}
                    onClick={() => startTransition(async () => {
                      const r = await enviarNotificaciones(asamblea.id);
                      if (r.success) {
                        const msg = `Enviados: ${r.enviados}${r.sinEmail ? ` · Sin email: ${r.sinEmail}` : ''}${r.errores ? ` · Errores: ${r.errores}` : ''}`;
                        showFeedback(r.errores ? 'warn' : 'ok', msg);
                        await cargar();
                      } else { showFeedback('err', r.error ?? 'Error al enviar'); }
                    })}
                    className="w-full py-3 rounded-xl text-sm font-semibold border-2
                      border-sky-400 text-sky-600 dark:text-sky-400 flex items-center justify-center gap-2
                      hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors disabled:opacity-50">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {isPending ? 'Enviando...' : `Enviar notificaciones con QR (${total} socios)`}
                  </button>

                  {feedback && (
                    <div className={`rounded-xl px-4 py-2.5 text-sm flex items-start gap-2 ${
                      feedback.type === 'ok'   ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-900' :
                      feedback.type === 'warn' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900' :
                                                 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900'
                    }`}>
                      {feedback.msg}
                    </div>
                  )}

                  <button disabled={isPending}
                    onClick={() => startTransition(async () => {
                      const r = await iniciarAsamblea(asamblea.id);
                      if (r.success) { await cargar(); setVista('checkin'); onSuccess(); }
                      else showFeedback('err', r.error ?? 'Error');
                    })}
                    className="w-full py-3 rounded-xl text-sm font-bold text-white flex items-center
                      justify-center gap-2 disabled:opacity-50 shadow-sm hover:shadow-md
                      hover:-translate-y-px active:translate-y-0 transition-all"
                    style={{ background: 'linear-gradient(135deg,#0A4F6F,#0EA5E9)' }}>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {isPending ? 'Iniciando...' : 'Iniciar Asamblea'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── Vista CHECK-IN ── */}
          {vista === 'checkin' && asamblea.estado === 'en_curso' && (
            <div className="space-y-4">

              {/* Quórum */}
              <div className="rounded-xl border border-gray-100 dark:border-slate-700
                bg-gray-50 dark:bg-slate-800/60 p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-gray-700 dark:text-slate-300">Quórum en tiempo real</span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-xl font-bold text-gray-900 dark:text-white">{presentes}</span>
                    <span className="text-sm text-gray-400">/{total}</span>
                    <span className={`ml-1 text-sm font-bold ${porcentaje >= 50 ? 'text-green-600 dark:text-green-400' : 'text-amber-500'}`}>
                      ({porcentaje}%)
                    </span>
                  </div>
                </div>
                <div className="w-full h-3 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${porcentaje}%`,
                      background: porcentaje >= 50
                        ? 'linear-gradient(90deg,#0A4F6F,#0EA5E9)'
                        : 'linear-gradient(90deg,#f59e0b,#f97316)',
                    }} />
                </div>
                <div className="flex items-center justify-between mt-2">
                  <p className="text-xs text-gray-400 dark:text-slate-500">
                    {porcentaje >= 50
                      ? '✓ Quórum alcanzado (≥50%)'
                      : `Faltan ${Math.ceil(total * 0.5) - presentes} para quórum`}
                  </p>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    porcentaje >= 50
                      ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400'
                  }`}>
                    {porcentaje >= 50 ? 'Quórum ✓' : 'Pendiente'}
                  </span>
                </div>
              </div>

              {/* Feedback toast */}
              {feedback && (
                <div className={`rounded-xl px-4 py-2.5 text-sm flex items-center gap-2 border ${
                  feedback.type === 'ok'   ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900' :
                  feedback.type === 'warn' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900' :
                                             'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900'
                }`}>
                  {feedback.type === 'ok' && (
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  {feedback.msg}
                </div>
              )}

              {/* Escáner QR */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  Escanear credencial QR
                </p>
                <div className="rounded-xl overflow-hidden border border-gray-100 dark:border-slate-700">
                  <Html5QrcodeScanner onScan={(id: string) => handleRegistrar(id)} />
                </div>
              </div>

              {/* Búsqueda manual */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  O buscar por nombre / folio
                </p>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Nombre, apellidos o folio..."
                    className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                      bg-white dark:bg-slate-800 pl-10 pr-4 py-2.5 text-sm
                      text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500
                      focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20" />
                  {searchingManual && (
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                      <svg className="w-4 h-4 animate-spin text-sky-500" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    </div>
                  )}
                </div>
                {searchResults.length > 0 && (
                  <div className="mt-1 border border-gray-200 dark:border-slate-600 rounded-xl overflow-hidden shadow-sm">
                    {searchResults.map(s => (
                      <button key={s.id} onClick={() => handleRegistrar(s.id)}
                        className="w-full px-4 py-3 text-left hover:bg-sky-50 dark:hover:bg-slate-700
                          flex items-center justify-between border-b last:border-0
                          border-gray-100 dark:border-slate-700/60 transition-colors">
                        <div>
                          <p className="text-sm font-medium text-gray-800 dark:text-white">
                            {s.nombre} {s.apellidos}
                          </p>
                          <p className="text-xs text-gray-400 dark:text-slate-500">{s.folio}</p>
                        </div>
                        <span className="flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400
                          font-semibold shrink-0 ml-3">
                          Registrar
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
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
                  Últimos registros ({asistencia.filter(a => a.estado === 'presente').length})
                </p>
                <div className="space-y-1 max-h-44 overflow-y-auto rounded-xl">
                  {asistencia.filter(a => a.estado === 'presente').slice(0, 12).map((a, i) => (
                    <div key={a.id}
                      className="flex items-center justify-between
                        bg-green-50/80 dark:bg-green-900/10 border border-green-100 dark:border-green-900/20
                        rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-green-400 dark:text-green-600 w-5 text-right">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="text-sm text-gray-800 dark:text-white">
                          {a.citizen?.nombre} {a.citizen?.apellidos}
                        </span>
                      </div>
                      {a.hora_registro && (
                        <span className="text-xs text-gray-400 dark:text-slate-500 shrink-0 ml-3 font-mono">
                          {new Date(a.hora_registro).toLocaleTimeString('es-MX', {
                            hour: '2-digit', minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                  ))}
                  {asistencia.filter(a => a.estado === 'presente').length === 0 && (
                    <p className="text-xs text-gray-400 dark:text-slate-500 text-center py-6">
                      Aún no hay registros de asistencia
                    </p>
                  )}
                </div>
              </div>

              {/* Cerrar asamblea */}
              <button disabled={isPending}
                onClick={() => startTransition(async () => {
                  const r = await cerrarAsamblea(asamblea.id);
                  if (r.success) {
                    showFeedback('ok', `Asamblea cerrada. Multas generadas: ${r.multasGeneradas}`);
                    await cargar();
                    setVista('resumen');
                    onSuccess();
                  } else { showFeedback('err', r.error ?? 'Error al cerrar'); }
                })}
                className="w-full py-3 rounded-xl text-sm font-bold border-2 flex items-center justify-center gap-2
                  border-red-300 text-red-600 dark:text-red-400 dark:border-red-800
                  hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                {isPending ? 'Cerrando...' : 'Cerrar Asamblea y Generar Multas'}
              </button>
            </div>
          )}

          {/* ── Vista RESUMEN ── */}
          {vista === 'resumen' && (
            <div className="space-y-4">

              {/* Stats */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Presentes', value: presentes,
                    num: 'text-green-600 dark:text-green-400',
                    bg: 'bg-green-50 dark:bg-green-900/10 border-green-100 dark:border-green-900/30',
                    icon: <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg> },
                  { label: 'Ausentes', value: ausentes,
                    num: 'text-red-500 dark:text-red-400',
                    bg: 'bg-red-50 dark:bg-red-900/10 border-red-100 dark:border-red-900/30',
                    icon: <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg> },
                  { label: 'Total', value: total,
                    num: 'text-gray-800 dark:text-white',
                    bg: 'bg-gray-50 dark:bg-slate-800/60 border-gray-100 dark:border-slate-700',
                    icon: <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
                    </svg> },
                ].map(s => (
                  <div key={s.label}
                    className={`rounded-xl border ${s.bg} px-3 py-4 flex flex-col items-center text-center gap-1.5`}>
                    <div className="w-8 h-8 rounded-lg bg-white/60 dark:bg-slate-800/60 flex items-center justify-center">
                      {s.icon}
                    </div>
                    <p className={`text-2xl font-bold ${s.num}`}>{s.value}</p>
                    <p className="text-[10px] text-gray-400 dark:text-slate-500 font-semibold uppercase tracking-wide">
                      {s.label}
                    </p>
                  </div>
                ))}
              </div>

              {/* Barra de asistencia */}
              <div className="rounded-xl border border-gray-100 dark:border-slate-700
                bg-gray-50 dark:bg-slate-800/60 px-5 py-4">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-sm font-semibold text-gray-700 dark:text-slate-300">
                    Tasa de asistencia
                  </span>
                  <span className={`text-xl font-bold ${
                    porcentaje >= 50 ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'
                  }`}>
                    {porcentaje}%
                  </span>
                </div>
                <div className="w-full h-3 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all"
                    style={{
                      width: `${porcentaje}%`,
                      background: porcentaje >= 50
                        ? 'linear-gradient(90deg,#16a34a,#22c55e)'
                        : 'linear-gradient(90deg,#dc2626,#f87171)',
                    }} />
                </div>
                <p className="text-xs text-gray-400 dark:text-slate-500 mt-2">
                  {presentes} de {total} socios asistieron ·{' '}
                  <span className={`font-medium ${porcentaje >= 50 ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
                    {porcentaje >= 50 ? 'Quórum alcanzado' : 'Sin quórum'}
                  </span>
                </p>
              </div>

              {/* Lista de asistencia */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400
                  dark:text-slate-500 mb-2">
                  Lista de asistencia
                </p>
                <div className="rounded-xl border border-gray-100 dark:border-slate-700 overflow-hidden">
                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-50 dark:divide-slate-700/60">
                    {asistencia.map(a => (
                      <div key={a.id}
                        className="flex items-center justify-between px-4 py-2.5
                          bg-white dark:bg-slate-800/40
                          hover:bg-gray-50 dark:hover:bg-slate-700/30 transition-colors">
                        <div className="min-w-0 flex-1 mr-3">
                          <p className="text-sm font-medium text-gray-800 dark:text-white truncate">
                            {a.citizen?.nombre} {a.citizen?.apellidos}
                          </p>
                          <p className="text-xs text-gray-400 dark:text-slate-500 font-mono">{a.citizen?.folio}</p>
                        </div>
                        <span className={`shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          a.estado === 'presente'
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                            : a.estado === 'justificado'
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400'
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
              text-gray-600 dark:text-slate-300 border border-gray-200 dark:border-slate-600
              hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
