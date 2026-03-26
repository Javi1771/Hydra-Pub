"use client";

import { useCallback, useRef, useState } from "react";

type CaptureStatus =
  | { type: "idle" }
  | { type: "connecting" }
  | { type: "esperando" }
  | { type: "leyendo" }
  | { type: "success"; hash: string }
  | { type: "error"; msg: string };

interface Props {
  onCapture: (hash: string) => void;
  onClear:   () => void;
}

export function HuellaCapture({ onCapture, onClear }: Props) {
  const [status, setStatus] = useState<CaptureStatus>({ type: "idle" });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const deviceRef = useRef<USBDevice | null>(null);
  const abortRef  = useRef<AbortController | null>(null);

  /* Cancela y limpia todo */
  const reset = useCallback(async () => {
    abortRef.current?.abort();
    if (deviceRef.current) {
      const fp = await import("@/lib/fingerprint/uru4500");
      await fp.cerrarLector(deviceRef.current).catch(() => {});
      deviceRef.current = null;
    }
    setStatus({ type: "idle" });
    onClear();
  }, [onClear]);

  const handleConectar = useCallback(async () => {
    setStatus({ type: "connecting" });
    try {
      const fp  = await import("@/lib/fingerprint/uru4500");
      const dev = await fp.abrirLector();
      deviceRef.current = dev;
      abortRef.current  = new AbortController();

      const imagen = await fp.capturarHuella(
        dev,
        (s) => setStatus({ type: s }),
        abortRef.current.signal,
      );

      if (canvasRef.current) fp.renderizarHuella(canvasRef.current, imagen);
      const hash = await fp.hashHuella(imagen);

      setStatus({ type: "success", hash });
      onCapture(hash);

      await fp.cerrarLector(dev).catch(() => {});
      deviceRef.current = null;

    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Error desconocido";

      // El usuario cerró el diálogo de selección → volver a idle sin error
      if (/no device selected|cancelled|cancelado/i.test(msg)) {
        setStatus({ type: "idle" });
        return;
      }

      setStatus({ type: "error", msg });
      if (deviceRef.current) {
        const fp = await import("@/lib/fingerprint/uru4500");
        await fp.cerrarLector(deviceRef.current).catch(() => {});
        deviceRef.current = null;
      }
    }
  }, [onCapture]);

  // WBIOFAIL = Windows Biometric Service bloqueando el dispositivo (ya tiene Zadig)
  const isWbiFail  = status.type === "error" && status.msg.includes("WBIOFAIL");
  // Sin WinUSB todavía (primera vez en la PC)
  const needsZadig = status.type === "error" && !isWbiFail &&
    /driver|winusb|acceso|access|claim|interface|open/i.test(status.msg);

  // Mostrar el msg limpio sin el prefijo interno, preservando saltos de línea
  const errorDisplay =
    status.type === "error"
      ? status.msg.replace(/^WBIOFAIL:\s*/, "")
      : "";

  return (
    <div className="space-y-3">

      {/* ── Vista previa de la huella ─────────────────────────────────────── */}
      {status.type === "success" && (
        <canvas
          ref={canvasRef}
          className="mx-auto block rounded-lg border border-slate-200 dark:border-white/10"
          style={{ width: 178, height: 146 }}
        />
      )}
      {status.type !== "success" && (
        /* canvas oculto — sigue montado para poder dibujar al capturar */
        <canvas ref={canvasRef} className="hidden" />
      )}

      {/* ── Estado: idle ─────────────────────────────────────────────────── */}
      {status.type === "idle" && (
        <button
          type="button"
          onClick={handleConectar}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/5"
        >
          <span className="material-symbols-outlined text-[18px]">fingerprint</span>
          Conectar lector de huella
        </button>
      )}

      {/* ── Estado: conectando ───────────────────────────────────────────── */}
      {status.type === "connecting" && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
          <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
          Conectando al lector…
        </div>
      )}

      {/* ── Estado: esperando dedo ───────────────────────────────────────── */}
      {status.type === "esperando" && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-700 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <span className="inline-block h-3 w-3 shrink-0 animate-pulse rounded-full bg-amber-500" />
          <span className="flex-1">Lector conectado — Coloca el dedo en el scanner</span>
          <button
            type="button"
            onClick={reset}
            className="text-xs text-amber-500 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* ── Estado: leyendo imagen ───────────────────────────────────────── */}
      {status.type === "leyendo" && (
        <div className="flex items-center gap-2 rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-2.5 text-sm text-cyan-700 dark:border-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300">
          <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
          Leyendo huella…
        </div>
      )}

      {/* ── Estado: captura exitosa ──────────────────────────────────────── */}
      {status.type === "success" && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-700 dark:border-green-700 dark:bg-green-950/60 dark:text-green-300">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span className="flex-1">Huella capturada correctamente</span>
            <button
              type="button"
              onClick={reset}
              className="text-xs text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-200"
            >
              Volver a escanear
            </button>
          </div>
          <p className="break-all font-mono text-[10px] text-slate-400">
            {status.hash}
          </p>
        </div>
      )}

      {/* ── Estado: error ────────────────────────────────────────────────── */}
      {status.type === "error" && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-700 dark:bg-red-950/60 dark:text-red-300">
            <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
            <span className="flex-1 whitespace-pre-wrap break-words">{errorDisplay}</span>
            <button
              type="button"
              onClick={() => setStatus({ type: "idle" })}
              className="text-xs text-red-500 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200"
            >
              Reintentar
            </button>
          </div>

          {/* Zadig ya hecho y WBF deshabilitado pero sigue fallando */}
          {isWbiFail && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300 space-y-2">
              <p className="font-semibold">Lista de verificación (ya con WinUSB + WBF deshabilitado):</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  <strong>Reinicia Windows.</strong> Deshabilitar WbioSrvc a veces requiere reinicio
                  para liberar completamente el handle del dispositivo.
                </li>
                <li>
                  Abre <strong>Zadig</strong> →{" "}
                  <kbd className="rounded bg-amber-100 px-1 dark:bg-amber-900/60">Options → List All Devices</kbd>.
                  Verifica que la entrada seleccionada sea <strong>exactamente</strong>{" "}
                  &quot;U.are.U 4500&quot; (no &quot;U.are.U 4500 Interface 0&quot; u otra subinterfaz).
                  Si hay varias entradas, instala WinUSB en <strong>cada una</strong>.
                </li>
                <li>
                  Cierra <strong>todas las ventanas de Chrome / Edge</strong> antes de reconectar.
                  Chrome puede mantener un handle al device entre recargas de página.
                </li>
                <li>Desconecta el lector, espera 5 segundos, vuelve a conectarlo.</li>
                <li>Abre Chrome y vuelve a intentarlo en esta página.</li>
              </ol>
              <p className="text-amber-600 dark:text-amber-400">
                Si sigue fallando, copia el mensaje de error arriba y busca el número de interfaz
                que aparece en el detalle (ej. &quot;Interfaz 0&quot;, &quot;Interfaz 1&quot;).
              </p>
            </div>
          )}

          {/* Primera vez: falta WinUSB */}
          {needsZadig && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 space-y-1">
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                ¿Primera vez en esta PC?
              </p>
              <p>
                El lector necesita el driver WinUSB (incluido en Windows).
                Asígnalo una vez con{" "}
                <a
                  href="https://zadig.akeo.ie/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-cyan-600 underline dark:text-cyan-400"
                >
                  Zadig
                </a>
                :
              </p>
              <ol className="list-decimal list-inside space-y-0.5">
                <li>Descarga y abre Zadig</li>
                <li>Options → <strong>List All Devices</strong></li>
                <li>Selecciona <strong>U.are.U 4500</strong></li>
                <li>Elige <strong>WinUSB</strong> → clic <strong>Install Driver</strong></li>
              </ol>
              <p className="text-slate-400">Recarga la página y vuelve a intentarlo.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
