"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buscarMedidor, guardarLectura, obtenerMedidoresParaGeo } from "./actions";
import { createClient } from "@/lib/supabase/client";
import {
  saveLecturaLocal,
  fileToBase64,
} from "@/lib/lecturas-idb";
import type { Medidor, MedidorCercano } from "@/types/lecturas";

// ─── Tipos de paso ────────────────────────────────────────────────────────────

type Step =
  | "metodo"
  | "buscar"
  | "geolocalizando"
  | "cercanos"
  | "lectura"
  | "resumen"
  | "guardando"
  | "exito";

type Metodo = "manual" | "geolocalizacion";

// ─── Utilidades ───────────────────────────────────────────────────────────────

function haversineMetros(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R  = 6_371_000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a  = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistancia(metros: number): string {
  if (metros < 1000) return `${Math.round(metros)} m`;
  return `${(metros / 1000).toFixed(1)} km`;
}

function formatLectura(val: string | number): string {
  return Number(val).toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const textareaCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 " +
  "transition-colors resize-none disabled:opacity-50";

// ─── Props ────────────────────────────────────────────────────────────────────

interface TomarLecturaModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

// ─── Componente ───────────────────────────────────────────────────────────────

export default function TomarLecturaModal({
  open,
  onClose,
  onSuccess,
}: TomarLecturaModalProps) {
  // ── Estado del flujo ──
  const [step,    setStep]   = useState<Step>("metodo");
  const [metodo,  setMetodo] = useState<Metodo | null>(null);

  // ── Búsqueda manual ──
  const [busquedaInput,  setBusquedaInput]  = useState("");
  const [buscando,       setBuscando]       = useState(false);
  const [errorBusqueda,  setErrorBusqueda]  = useState<string | null>(null);

  // ── Geolocalización ──
  const [geoError,  setGeoError]  = useState<string | null>(null);
  const [cercanos,  setCercanos]  = useState<MedidorCercano[]>([]);

  // ── Medidor seleccionado ──
  const [medidorSel, setMedidorSel] = useState<Medidor | null>(null);

  // ── Datos de la lectura ──
  const [lecturaActual, setLecturaActual] = useState("");
  const [errorLectura,  setErrorLectura]  = useState<string | null>(null);
  const [foto,          setFoto]          = useState<File | null>(null);
  const [fotoPreview,   setFotoPreview]   = useState<string | null>(null);
  const [observacion,   setObservacion]   = useState("");

  // ── Guardado ──
  const [errorGuardar,     setErrorGuardar]     = useState<string | null>(null);
  const [guardadoOffline,  setGuardadoOffline]  = useState(false);

  const fotoInputRef = useRef<HTMLInputElement>(null);

  // Revocar preview al cambiar foto
  useEffect(() => {
    return () => {
      if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    };
  }, [fotoPreview]);

  if (!open) return null;

  // ─── Lectura anterior del medidor ────────────────────────────────────────
  const lecturaAnterior = medidorSel ? Number(medidorSel.ultima_lectura) : 0;
  const lecturaActualNum = parseFloat(lecturaActual);
  const consumo = isNaN(lecturaActualNum) ? 0 : lecturaActualNum - lecturaAnterior;

  // ─── Reset completo ───────────────────────────────────────────────────────
  function resetAll() {
    setStep("metodo");
    setMetodo(null);
    setBusquedaInput("");
    setBuscando(false);
    setErrorBusqueda(null);
    setGeoError(null);
    setCercanos([]);
    setMedidorSel(null);
    setLecturaActual("");
    setErrorLectura(null);
    if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    setFoto(null);
    setFotoPreview(null);
    setObservacion("");
    setErrorGuardar(null);
    setGuardadoOffline(false);
  }

  function handleClose() {
    if (step === "guardando") return;
    resetAll();
    onClose();
  }

  // ─── Selección de método ──────────────────────────────────────────────────
  function handleMetodo(m: Metodo) {
    setMetodo(m);
    if (m === "manual") {
      setStep("buscar");
    } else {
      iniciarGeo();
    }
  }

  // ─── Geolocalización ─────────────────────────────────────────────────────
  function iniciarGeo() {
    setStep("geolocalizando");
    setGeoError(null);

    if (!navigator.geolocation) {
      setGeoError("Este dispositivo no soporta geolocalización.");
      setStep("metodo");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const todos = await obtenerMedidoresParaGeo();

          const conDistancia: MedidorCercano[] = todos
            .filter((m) => m.latitud != null && m.longitud != null)
            .map((m) => ({
              ...m,
              distancia_m: haversineMetros(
                latitude,
                longitude,
                Number(m.latitud),
                Number(m.longitud)
              ),
            }))
            .sort((a, b) => a.distancia_m - b.distancia_m)
            .slice(0, 15);

          if (conDistancia.length === 0) {
            setGeoError(
              "No se encontraron medidores cercanos sin actualizar este mes."
            );
            setStep("metodo");
            return;
          }

          setCercanos(conDistancia);
          setStep("cercanos");
        } catch {
          setGeoError("Error al obtener medidores del servidor.");
          setStep("metodo");
        }
      },
      (err) => {
        const msgs: Record<number, string> = {
          1: "Permiso de ubicación denegado.",
          2: "No se pudo determinar la posición.",
          3: "Tiempo de espera agotado.",
        };
        setGeoError(msgs[err.code] ?? "Error de geolocalización.");
        setStep("metodo");
      },
      { enableHighAccuracy: true, timeout: 12_000 }
    );
  }

  // ─── Búsqueda manual ─────────────────────────────────────────────────────
  async function handleBuscar() {
    const q = busquedaInput.trim().toUpperCase();
    if (!q) {
      setErrorBusqueda("Ingresa el número de serie del medidor.");
      return;
    }
    setBuscando(true);
    setErrorBusqueda(null);
    const m = await buscarMedidor(q);
    setBuscando(false);

    if (!m) {
      setErrorBusqueda(`No se encontró ningún medidor activo con la serie "${q}".`);
      return;
    }
    setMedidorSel(m);
  }

  function handleCambiarMedidor() {
    setMedidorSel(null);
    setLecturaActual("");
    setErrorLectura(null);
    if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    setFoto(null);
    setFotoPreview(null);
    setObservacion("");
    setStep(metodo === "manual" ? "buscar" : "cercanos");
  }

  // ─── Seleccionar medidor desde lista geo ─────────────────────────────────
  function handleSeleccionarMedidor(m: Medidor) {
    setMedidorSel(m);
    setStep("lectura");
  }

  // ─── Continuar a resumen ──────────────────────────────────────────────────
  function handleContinuarLectura() {
    setErrorLectura(null);
    const num = parseFloat(lecturaActual);

    if (isNaN(num)) {
      setErrorLectura("Ingresa un número válido.");
      return;
    }
    if (num <= lecturaAnterior) {
      setErrorLectura(
        `La lectura actual debe ser mayor a la anterior (${formatLectura(lecturaAnterior)} m³).`
      );
      return;
    }
    setStep("resumen");
  }

  // ─── Cambio de foto ───────────────────────────────────────────────────────
  function handleFotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFoto(file);
    if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    setFotoPreview(URL.createObjectURL(file));
  }

  // ─── Guardar lectura ─────────────────────────────────────────────────────
  async function handleGuardar() {
    if (!medidorSel) return;
    setStep("guardando");
    setErrorGuardar(null);

    const fechaHora = new Date().toISOString();
    const consumoFinal = lecturaActualNum - lecturaAnterior;

    try {
      if (navigator.onLine) {
        // 1. Subir foto si existe
        let fotoUrl: string | null = null;
        if (foto) {
          const supabase = createClient();
          const ext = foto.name.split(".").pop() ?? "jpg";
          const fileName = `lectura_${crypto.randomUUID()}_${Date.now()}.${ext}`;
          const { data: up, error: upErr } = await supabase.storage
            .from("lecturas-fotos")
            .upload(fileName, foto, { contentType: foto.type });

          if (!upErr && up) {
            fotoUrl = supabase.storage
              .from("lecturas-fotos")
              .getPublicUrl(up.path).data.publicUrl;
          }
        }

        // 2. Guardar lectura en Supabase
        const result = await guardarLectura({
          medidor_id:       medidorSel.id,
          lectura_anterior: lecturaAnterior,
          lectura_actual:   lecturaActualNum,
          consumo:          consumoFinal,
          fecha_hora:       fechaHora,
          foto_url:         fotoUrl,
          observacion:      observacion.trim() || null,
          metodo_captura:   metodo!,
        });

        if (!result.success) {
          setErrorGuardar(result.error ?? "Error al guardar la lectura.");
          setStep("resumen");
          return;
        }

        setGuardadoOffline(false);
      } else {
        // Offline → IndexedDB
        let foto_base64: string | null = null;
        if (foto) foto_base64 = await fileToBase64(foto);

        await saveLecturaLocal({
          id:               crypto.randomUUID(),
          medidor_id:       medidorSel.id,
          numero_serie:     medidorSel.numero_serie,
          socio_nombre:     medidorSel.socio_nombre,
          ubicacion_texto:  medidorSel.ubicacion_texto,
          lectura_anterior: lecturaAnterior,
          lectura_actual:   lecturaActualNum,
          consumo:          consumoFinal,
          fecha_hora:       fechaHora,
          estado:           "pendiente",
          foto_base64,
          observacion:      observacion.trim() || null,
          metodo_captura:   metodo!,
        });

        setGuardadoOffline(true);
      }

      setStep("exito");
    } catch (err) {
      setErrorGuardar(
        err instanceof Error ? err.message : "Error inesperado."
      );
      setStep("resumen");
    }
  }

  function handleExitoClose() {
    resetAll();
    onSuccess();
    onClose();
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  const stepTitles: Record<Step, string> = {
    metodo:         "Tomar Lectura",
    buscar:         "Buscar Medidor",
    geolocalizando: "Obteniendo Ubicación",
    cercanos:       "Medidores Cercanos",
    lectura:        "Registrar Lectura",
    resumen:        "Confirmar Lectura",
    guardando:      "Guardando...",
    exito:          "¡Lectura Guardada!",
  };

  const stepSubtitles: Record<Step, string> = {
    metodo:         "Selecciona el método de identificación",
    buscar:         "Escribe el número de serie del medidor",
    geolocalizando: "Localizando medidores cercanos a ti",
    cercanos:       "Elige el medidor a registrar",
    lectura:        "Ingresa la lectura actual del medidor",
    resumen:        "Revisa los datos antes de guardar",
    guardando:      metodo === "geolocalizacion" ? "Enviando al servidor..." : "Guardando...",
    exito:          guardadoOffline ? "Guardada localmente" : "Registrada correctamente",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm px-4 py-8">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#131c2e] border border-slate-200 dark:border-white/[0.06] shadow-2xl">

        {/* ── Header ── */}
        {step !== "exito" && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
                <span className="material-symbols-outlined text-[18px] text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]">
                  speed
                </span>
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {stepTitles[step]}
                </h2>
                <p className="text-xs text-slate-400">{stepSubtitles[step]}</p>
              </div>
            </div>
            {step !== "guardando" && (
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/8 dark:hover:text-white transition-colors"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        )}

        {/* ── Contenido ── */}
        <div className="px-6 py-5">

          {/* ══ PASO: Método ═══════════════════════════════════════════════════ */}
          {step === "metodo" && (
            <div className="space-y-3">
              {geoError && (
                <p className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 px-3 py-2 text-sm text-red-600 dark:text-red-400">
                  {geoError}
                </p>
              )}

              <button
                type="button"
                onClick={() => handleMetodo("manual")}
                className="flex w-full items-center gap-4 rounded-xl border-2 border-slate-200 bg-white p-4 text-left transition hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-[var(--color-neon-cyan)] dark:hover:bg-[var(--color-neon-cyan)]/5"
              >
                <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06]">
                  <svg className="h-5 w-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                  </svg>
                </span>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Captura manual</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Escribe el número de serie del medidor</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleMetodo("geolocalizacion")}
                className="flex w-full items-center gap-4 rounded-xl border-2 border-slate-200 bg-white p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-emerald-500 dark:hover:bg-emerald-950/20"
              >
                <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06]">
                  <svg className="h-5 w-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                  </svg>
                </span>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Por geolocalización</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Busca medidores cercanos a tu posición</p>
                </div>
              </button>
            </div>
          )}

          {/* ══ PASO: Buscar medidor (manual) ══════════════════════════════════ */}
          {step === "buscar" && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="buscar-serie">Número de serie del medidor</Label>
                <div className="mt-2 flex gap-2">
                  <Input
                    id="buscar-serie"
                    value={busquedaInput}
                    onChange={(e) => setBusquedaInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === "Enter" && handleBuscar()}
                    placeholder="Ej. MED-001"
                    className="uppercase"
                    style={{ textTransform: "uppercase" }}
                    disabled={buscando}
                    autoFocus
                  />
                  <Button onClick={handleBuscar} isLoading={buscando} className="shrink-0">
                    Buscar
                  </Button>
                </div>
                {errorBusqueda && (
                  <p className="mt-2 text-sm text-red-500">{errorBusqueda}</p>
                )}
              </div>

              {/* Resultado de búsqueda */}
              {medidorSel && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-950/20 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <svg className="h-4 w-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                      Medidor encontrado
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white">{medidorSel.socio_nombre}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{medidorSel.ubicacion_texto}</p>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    Lectura anterior:{" "}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatLectura(medidorSel.ultima_lectura)} m³
                    </span>
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                <Button type="button" variant="outline" onClick={() => setStep("metodo")}>
                  Atrás
                </Button>
                {medidorSel && (
                  <Button onClick={() => setStep("lectura")} className="flex-1">
                    Continuar
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* ══ PASO: Geolocalizando ════════════════════════════════════════════ */}
          {step === "geolocalizando" && (
            <div className="flex flex-col items-center py-10 text-center">
              <svg className="mb-4 h-10 w-10 animate-spin text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Obteniendo tu ubicación...
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Asegúrate de tener el GPS activado
              </p>
            </div>
          )}

          {/* ══ PASO: Medidores cercanos ════════════════════════════════════════ */}
          {step === "cercanos" && (
            <div className="space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Medidores sin lectura este mes, ordenados por proximidad:
              </p>
              <div className="space-y-2">
                {cercanos.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSeleccionarMedidor(m)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 text-left transition hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 dark:hover:border-[var(--color-neon-cyan)] dark:hover:bg-[var(--color-neon-cyan)]/5"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {m.socio_nombre}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{m.numero_serie} · {m.ubicacion_texto}</p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Últ. lectura:{" "}
                        <span className="font-medium">{formatLectura(m.ultima_lectura)} m³</span>
                      </p>
                    </div>
                    <span className="ml-3 shrink-0 rounded-full bg-[var(--color-primary)]/10 dark:bg-[var(--color-neon-cyan)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]">
                      {formatDistancia(m.distancia_m)}
                    </span>
                  </button>
                ))}
              </div>
              <Button type="button" variant="outline" onClick={() => setStep("metodo")} className="w-full">
                Atrás
              </Button>
            </div>
          )}

          {/* ══ PASO: Registrar lectura ═════════════════════════════════════════ */}
          {step === "lectura" && medidorSel && (
            <div className="space-y-4">
              {/* Info del medidor */}
              <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 px-4 py-3">
                <p className="font-semibold text-slate-900 dark:text-white">{medidorSel.socio_nombre}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{medidorSel.ubicacion_texto}</p>
                <p className="mt-1 text-xs font-mono text-slate-400">{medidorSel.numero_serie}</p>
              </div>

              {/* Lectura anterior (referencia) */}
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Lectura anterior
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {formatLectura(medidorSel.ultima_lectura)}{" "}
                  <span className="text-base font-normal text-slate-400">m³</span>
                </p>
              </div>

              {/* Input lectura actual */}
              <div>
                <Label htmlFor="lectura-actual">Lectura actual (m³)</Label>
                <Input
                  id="lectura-actual"
                  type="number"
                  step="0.01"
                  min={lecturaAnterior + 0.01}
                  value={lecturaActual}
                  onChange={(e) => {
                    setLecturaActual(e.target.value);
                    setErrorLectura(null);
                  }}
                  placeholder={`Mayor a ${formatLectura(medidorSel.ultima_lectura)}`}
                  className="mt-1 text-lg"
                  autoFocus
                />
                {errorLectura && (
                  <p className="mt-1 text-sm text-red-500">{errorLectura}</p>
                )}
                {lecturaActual && !errorLectura && !isNaN(lecturaActualNum) && lecturaActualNum > lecturaAnterior && (
                  <p className="mt-1 text-sm text-emerald-600 dark:text-emerald-400">
                    Consumo este mes: <strong>{formatLectura(consumo)} m³</strong>
                  </p>
                )}
              </div>

              {/* Foto del medidor (opcional) */}
              <div>
                <Label>Foto del medidor <span className="text-slate-400 font-normal">(opcional)</span></Label>
                <input
                  ref={fotoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFotoChange}
                />
                {fotoPreview ? (
                  <div className="mt-2 space-y-2">
                    <img
                      src={fotoPreview}
                      alt="Vista previa"
                      className="h-36 w-full rounded-xl object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => fotoInputRef.current?.click()}
                      className="text-sm text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)] hover:underline"
                    >
                      Cambiar foto
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fotoInputRef.current?.click()}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 dark:border-white/10 py-5 text-sm text-slate-500 transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:hover:border-[var(--color-neon-cyan)] dark:hover:text-[var(--color-neon-cyan)]"
                  >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                    </svg>
                    Tomar foto del medidor
                  </button>
                )}
              </div>

              {/* Observación (opcional) */}
              <div>
                <Label htmlFor="observacion">Observación <span className="text-slate-400 font-normal">(opcional)</span></Label>
                <textarea
                  id="observacion"
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value)}
                  placeholder="Daño en el medidor, acceso dificultoso, etc."
                  rows={2}
                  className={`${textareaCls} mt-1`}
                />
              </div>

              <div className="flex gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                <Button type="button" variant="outline" onClick={handleCambiarMedidor}>
                  Cambiar medidor
                </Button>
                <Button onClick={handleContinuarLectura} className="flex-1">
                  Continuar
                </Button>
              </div>
            </div>
          )}

          {/* ══ PASO: Resumen ═══════════════════════════════════════════════════ */}
          {step === "resumen" && medidorSel && (
            <div className="space-y-4">
              {!navigator.onLine && (
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                  <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                  Sin conexión — se guardará localmente y se sincronizará al recuperar señal.
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">
                {[
                  ["Medidor",          medidorSel.numero_serie],
                  ["Titular",          medidorSel.socio_nombre],
                  ["Ubicación",        medidorSel.ubicacion_texto],
                  ["Lectura anterior", `${formatLectura(medidorSel.ultima_lectura)} m³`],
                  ["Lectura actual",   `${formatLectura(lecturaActualNum)} m³`],
                  ["Consumo",          `${formatLectura(consumo)} m³`],
                  ["Método",           metodo === "manual" ? "Manual" : "Geolocalización"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between px-4 py-2.5 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{label}</span>
                    <span className="font-medium text-slate-900 dark:text-white">{value}</span>
                  </div>
                ))}

                {observacion && (
                  <div className="px-4 py-2.5 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">Observación</span>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{observacion}</p>
                  </div>
                )}

                {fotoPreview && (
                  <div className="px-4 py-3">
                    <span className="text-sm text-slate-500 dark:text-slate-400">Foto</span>
                    <img
                      src={fotoPreview}
                      alt="Evidencia"
                      className="mt-2 h-28 w-full rounded-lg object-cover"
                    />
                  </div>
                )}
              </div>

              {errorGuardar && (
                <p className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 px-3 py-2 text-sm text-red-600 dark:text-red-400">
                  {errorGuardar}
                </p>
              )}

              <div className="flex gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                <Button type="button" variant="outline" onClick={() => setStep("lectura")}>
                  Editar
                </Button>
                <Button onClick={handleGuardar} className="flex-1">
                  {navigator.onLine ? "Guardar lectura" : "Guardar sin conexión"}
                </Button>
              </div>
            </div>
          )}

          {/* ══ PASO: Guardando ════════════════════════════════════════════════ */}
          {step === "guardando" && (
            <div className="flex flex-col items-center py-10 text-center">
              <svg className="mb-4 h-10 w-10 animate-spin text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {navigator.onLine ? "Guardando en el servidor..." : "Guardando localmente..."}
              </p>
            </div>
          )}

          {/* ══ PASO: Éxito ════════════════════════════════════════════════════ */}
          {step === "exito" && (
            <div className="flex flex-col items-center py-10 text-center">
              <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                <svg className="h-8 w-8 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </span>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                ¡Lectura registrada!
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {guardadoOffline
                  ? "Guardada localmente. Se sincronizará cuando haya conexión."
                  : "La lectura se guardó correctamente en el servidor."}
              </p>
              <Button onClick={handleExitoClose} className="mt-6 w-full">
                Tomar otra lectura
              </Button>
              <button
                type="button"
                onClick={() => { resetAll(); onClose(); }}
                className="mt-2 w-full rounded-lg py-2 text-sm text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
