"use client";

/**
 * QrCameraScanner
 *
 * Abre la cámara y detecta automáticamente el UUID del recibo.
 * Usa html5-qrcode (ya instalado) importado de forma dinámica para
 * evitar problemas con SSR.
 *
 * Props:
 *   onScanSuccess(uuid) — llamado cuando se detecta un UUID válido
 *   onClose            — llamado cuando el usuario cierra el escáner
 */

import { useEffect, useRef, useState } from "react";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface Props {
  onScanSuccess: (uuid: string) => void;
  onClose: () => void;
}

type Status = "starting" | "scanning" | "found" | "error";

export default function QrCameraScanner({ onScanSuccess, onClose }: Props) {
  const [status, setStatus]   = useState<Status>("starting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Unique element id to avoid collisions if the component mounts more than once
  const elementId  = useRef(`hydra-qr-${Math.random().toString(36).slice(2, 8)}`);
  const stopRef    = useRef<(() => Promise<void>) | null>(null);
  const doneRef    = useRef(false);
  const stoppedRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    const id    = elementId.current;

    (async () => {
      try {
        // Dynamic import — html5-qrcode accesses `window`, so it must run client-side
        const { Html5Qrcode } = await import("html5-qrcode");

        if (!mounted || !document.getElementById(id)) return;

        const qr = new Html5Qrcode(id);
        const safeStop = async () => {
          if (stoppedRef.current) return;
          stoppedRef.current = true;
          try { await qr.stop(); } catch { /* ya detenido */ }
        };
        stopRef.current = safeStop;

        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 180, height: 180 }, aspectRatio: 1.333 },
          (decodedText: string) => {
            if (!mounted || doneRef.current) return;
            const uuid = decodedText.trim();
            if (!UUID_REGEX.test(uuid)) return;

            doneRef.current = true;
            if (mounted) setStatus("found");

            safeStop().finally(() => { if (mounted) onScanSuccess(uuid); });
          },
          () => {}, // frame sin QR — ignorar
        );

        if (mounted) setStatus("scanning");
      } catch (e: unknown) {
        if (!mounted) return;
        const msg = e instanceof Error ? e.message : String(e);

        if (/permission|denied|notallowed/i.test(msg)) {
          setErrorMsg("Acceso a la cámara denegado. Permite el permiso en el navegador e intenta de nuevo.");
        } else if (/notfound|no camera/i.test(msg)) {
          setErrorMsg("No se encontró ninguna cámara en este dispositivo.");
        } else {
          setErrorMsg("No se pudo iniciar la cámara.");
        }
        setStatus("error");
      }
    })();

    return () => {
      mounted = false;
      stopRef.current?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex justify-center">
      <div className="w-full max-w-xs rounded-2xl border-2 border-cyan-400 dark:border-cyan-500 overflow-hidden shadow-lg">

        {/* ── Barra superior ──────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-3 py-2 bg-cyan-600 dark:bg-cyan-700">
          <div className="flex items-center gap-1.5 text-white">
            <span className="material-symbols-outlined text-[18px]">qr_code_scanner</span>
            <span className="text-xs font-semibold">Escáner QR</span>

            {status === "scanning" && (
              <span className="flex items-center gap-1 text-[11px] text-cyan-100">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-cyan-200 animate-pulse" />
                Escaneando…
              </span>
            )}
            {status === "found" && (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-green-200">
                <span className="material-symbols-outlined text-[13px]">check_circle</span>
                Detectado
              </span>
            )}
            {status === "starting" && (
              <span className="text-[11px] text-cyan-100">Iniciando…</span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar escáner"
            className="text-white/70 hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* ── Área de cámara ──────────────────────────────────────────────── */}
        {status === "error" ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-8 text-center bg-slate-900 dark:bg-slate-950">
            <span className="material-symbols-outlined text-4xl text-red-400">videocam_off</span>
            <p className="text-xs text-red-300 leading-relaxed">{errorMsg}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-white/10 text-white text-xs hover:bg-white/20 transition-colors"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <div className="relative bg-black">
            {/* html5-qrcode monta el video aquí */}
            <div id={elementId.current} className="w-full" />

            {/* Overlay: iniciando */}
            {status === "starting" && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 text-white"
                style={{ minHeight: 240 }}
              >
                <span className="material-symbols-outlined text-4xl animate-spin">sync</span>
                <span className="text-xs">Iniciando cámara…</span>
              </div>
            )}

            {/* Overlay: QR encontrado */}
            {status === "found" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white">
                <span className="material-symbols-outlined text-5xl text-green-400">check_circle</span>
                <span className="text-xs font-semibold text-green-300">QR leído correctamente</span>
              </div>
            )}
          </div>
        )}

        {/* ── Pie ─────────────────────────────────────────────────────────── */}
        {status === "scanning" && (
          <p className="px-3 py-1.5 bg-slate-900 text-[11px] text-slate-400 text-center">
            Apunta al código QR del recibo
          </p>
        )}
      </div>
    </div>
  );
}
