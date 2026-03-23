"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { subirPdfFirmado, actualizarLecturaInicial, type ContratoDetalle } from "./actions";

interface VerContratoModalProps {
  contrato: ContratoDetalle | null;
  onClose: () => void;
  onSuccess: () => void;
}

// ─── Section Header ───────────────────────────────────────────────────────────
type SectionAccent = "blue" | "amber" | "emerald" | "violet";

const ACCENT: Record<SectionAccent, { bar: string; iconBg: string; iconText: string; badge: string }> = {
  blue:    { bar: "bg-blue-500",    iconBg: "bg-blue-100 dark:bg-blue-500/15 ring-blue-300/60 dark:ring-blue-500/25",       iconText: "text-blue-600 dark:text-blue-400",       badge: "bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400" },
  amber:   { bar: "bg-amber-400",   iconBg: "bg-amber-100 dark:bg-amber-500/15 ring-amber-300/60 dark:ring-amber-500/25",   iconText: "text-amber-600 dark:text-amber-400",     badge: "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  emerald: { bar: "bg-emerald-500", iconBg: "bg-emerald-100 dark:bg-emerald-500/15 ring-emerald-300/60 dark:ring-emerald-500/25", iconText: "text-emerald-600 dark:text-emerald-400", badge: "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  violet:  { bar: "bg-violet-500",  iconBg: "bg-violet-100 dark:bg-violet-500/15 ring-violet-300/60 dark:ring-violet-500/25", iconText: "text-violet-600 dark:text-violet-400",   badge: "bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400" },
};

function SectionHeader({
  icon, title, accent, active, onToggle, badge,
}: {
  icon: string; title: string; accent: SectionAccent;
  active: boolean; onToggle: () => void; badge?: string;
}) {
  const ac = ACCENT[accent];
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left
        hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors group"
    >
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${ac.iconBg}`}>
        <span className={`material-symbols-outlined text-[18px] ${ac.iconText}`}>{icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-none">{title}</p>
          {badge && (
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none ${ac.badge}`}>
              {badge}
            </span>
          )}
        </div>
        <div className="mt-1.5 h-0.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
          <div className={`h-full rounded-full w-full ${ac.bar} opacity-30`} />
        </div>
      </div>
      <span className={`material-symbols-outlined text-[20px] text-slate-400 transition-transform duration-200
        ${active ? "rotate-180" : ""}`}>
        expand_more
      </span>
    </button>
  );
}

// ─── Field display ─────────────────────────────────────────────────────────────
function Field({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[10.5px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-0.5">{label}</dt>
      <dd className={`text-sm text-slate-800 dark:text-slate-200 font-medium ${mono ? "font-mono text-xs" : ""}`}>
        {value || <span className="italic text-slate-300 dark:text-slate-600 font-normal">—</span>}
      </dd>
    </div>
  );
}

// ─── Estado badge ─────────────────────────────────────────────────────────────
function EstadoBadge({ estado }: { estado: string }) {
  const styles: Record<string, string> = {
    activo:     "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 ring-emerald-300/60 dark:ring-emerald-500/25",
    suspendido: "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 ring-amber-300/60 dark:ring-amber-500/25",
    cancelado:  "bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-400 ring-red-300/60 dark:ring-red-500/25",
  };
  const icons: Record<string, string> = {
    activo: "check_circle", suspendido: "pause_circle", cancelado: "cancel",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ring-1 ${styles[estado] ?? "bg-slate-100 text-slate-600"}`}>
      <span className="material-symbols-outlined text-[12px]">{icons[estado] ?? "circle"}</span>
      {estado.charAt(0).toUpperCase() + estado.slice(1)}
    </span>
  );
}

// ─── Genera HTML del contrato ──────────────────────────────────────────────────
function generarHtmlContrato(c: ContratoDetalle): string {
  const fecha = new Date(c.created_at).toLocaleDateString("es-MX", {
    day: "numeric", month: "long", year: "numeric",
  });
  const nombreCompleto = c.citizen ? `${c.citizen.nombre} ${c.citizen.apellidos}` : "—";
  const firmaImg = c.firma_url
    ? `<img src="${c.firma_url}" style="max-height:80px;max-width:220px;display:block;" alt="Firma digital"/>`
    : `<div style="border-bottom:1px solid #000;width:220px;height:60px;"></div>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Contrato ${c.numero_contrato} — Asociación Pozo de Agua Cazadero</title>
  <style>
    @page { size: Letter; margin: 2.5cm 2cm; }
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; color: #111; line-height: 1.55; }
    .header { text-align:center; border-bottom: 2px solid #1a4f6f; padding-bottom: 14px; margin-bottom: 18px; }
    .header h1 { font-size: 13pt; text-transform: uppercase; letter-spacing: .05em; color: #1a4f6f; }
    .header p  { font-size: 9pt; color: #555; margin-top: 2px; }
    .contrato-num { text-align: right; font-size: 9.5pt; color:#555; margin-bottom: 14px; }
    .contrato-num strong { color:#1a4f6f; }
    h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: .04em; color:#1a4f6f; border-bottom: 1px solid #1a4f6f; padding-bottom: 3px; margin: 18px 0 10px; }
    .datos-table { width:100%; border-collapse: collapse; font-size:10.5pt; }
    .datos-table td { padding: 4px 6px; vertical-align: top; }
    .datos-table td:first-child { width:42%; font-weight: bold; color:#333; }
    .clausula { margin-bottom: 10px; font-size: 10.5pt; text-align: justify; }
    .firmas { margin-top: 40px; display: flex; justify-content: space-between; }
    .firma-bloque { text-align: center; width: 45%; }
    .firma-bloque .linea { border-top: 1px solid #111; margin-top: 6px; padding-top: 4px; font-size: 9.5pt; }
    @media print { .no-print { display: none !important; } body { font-size: 10.5pt; } }
    @media screen { body { max-width: 800px; margin: 0 auto; padding: 32px 24px; background: #f5f5f5; } .contrato-wrap { background:#fff; padding:36px 48px; box-shadow: 0 2px 12px rgba(0,0,0,.15); } }
    .print-bar { position: sticky; top:0; background:#1a4f6f; color:#fff; padding: 10px 20px; display:flex; align-items:center; justify-content:space-between; margin-bottom:24px; border-radius: 6px; }
    .print-bar span { font-family: Arial, sans-serif; font-size: 13px; }
    .btn-print { background:#fff; color:#1a4f6f; border:none; padding: 7px 18px; border-radius:4px; font-size:13px; font-weight:600; cursor:pointer; font-family:Arial,sans-serif; }
    .btn-print:hover { background:#e8f4fb; }
  </style>
</head>
<body>
  <div class="no-print print-bar">
    <span>Vista previa del contrato — use el botón para imprimir o guardar como PDF</span>
    <button class="btn-print" onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>
  </div>
  <div class="contrato-wrap">
    <div class="header">
      <h1>Asociación Civil del Pozo de Agua Cazadero</h1>
      <p>Contrato de Suministro de Agua Potable</p>
    </div>
    <div class="contrato-num">Contrato N°: <strong>${c.numero_contrato}</strong> &nbsp;|&nbsp; Fecha: ${fecha}</div>
    <h2>I. Datos del Socio</h2>
    <table class="datos-table">
      <tr><td>Nombre completo:</td><td>${nombreCompleto}</td></tr>
      <tr><td>Folio de socio:</td><td>${c.citizen?.folio ?? "—"}</td></tr>
      <tr><td>CURP:</td><td>${c.citizen?.curp ?? "—"}</td></tr>
      <tr><td>Teléfono:</td><td>${c.citizen?.telefono ?? "—"}</td></tr>
    </table>
    <h2>II. Datos del Servicio</h2>
    <table class="datos-table">
      <tr><td>Dirección de suministro:</td><td>${c.direccion_suministro}</td></tr>
      ${c.latitud && c.longitud ? `<tr><td>Coordenadas GPS:</td><td>${c.latitud.toFixed(6)}, ${c.longitud.toFixed(6)}</td></tr>` : ""}
      <tr><td>No. de serie del medidor:</td><td>${c.medidor?.numero_serie ?? "—"}</td></tr>
      <tr><td>Lectura inicial:</td><td>${c.medidor?.lectura_inicial ?? "0"} m³</td></tr>
    </table>
    <h2>III. Cláusulas del Contrato</h2>
    <div class="clausula"><strong>PRIMERA. OBJETO.</strong> La Asociación Civil del Pozo de Agua Cazadero, en lo sucesivo "LA ASOCIACIÓN", se obliga a suministrar agua potable al SOCIO identificado en el apartado I de este instrumento, en el domicilio señalado como dirección de suministro, conforme a las disposiciones del presente contrato y el reglamento interno vigente.</div>
    <div class="clausula"><strong>SEGUNDA. VIGENCIA.</strong> El presente contrato tendrá vigencia indefinida a partir de la fecha de su firma, y podrá ser rescindido por cualquiera de las partes mediante aviso por escrito con al menos treinta (30) días naturales de anticipación.</div>
    <div class="clausula"><strong>TERCERA. MEDIDOR.</strong> El SOCIO acepta que se le ha instalado el medidor con número de serie indicado en el apartado II, el cual es propiedad de LA ASOCIACIÓN. El SOCIO es responsable de su custodia y deberá reportar cualquier anomalía, daño o robo. Queda estrictamente prohibida la manipulación o extracción del medidor sin autorización.</div>
    <div class="clausula"><strong>CUARTA. CUOTAS Y PAGOS.</strong> El SOCIO se obliga a cubrir puntualmente las cuotas que determine la asamblea general de socios, así como los conceptos de cargo vigentes. Los pagos deberán realizarse dentro de los plazos establecidos. El incumplimiento podrá derivar en la suspensión temporal o definitiva del servicio.</div>
    <div class="clausula"><strong>QUINTA. USO RACIONAL DEL AGUA.</strong> El SOCIO se compromete a hacer un uso responsable y racional del agua, evitando fugas, desperdicios o destinos distintos al consumo doméstico, salvo autorización expresa de LA ASOCIACIÓN.</div>
    <div class="clausula"><strong>SEXTA. SUSPENSIÓN DEL SERVICIO.</strong> LA ASOCIACIÓN podrá suspender el servicio sin responsabilidad en casos de: (a) falta de pago de dos o más cuotas consecutivas; (b) daño o manipulación del medidor; (c) uso no autorizado del suministro; (d) incumplimiento de cualquier disposición del reglamento interno.</div>
    <div class="clausula"><strong>SÉPTIMA. DERECHOS DEL SOCIO.</strong> El SOCIO tendrá derecho a: (a) recibir el servicio de agua potable de manera continua; (b) participar con voz y voto en las asambleas; (c) solicitar revisión de su medidor; (d) conocer los estados de cuenta y recibos de pago.</div>
    <div class="clausula"><strong>OCTAVA. CONFORMIDAD.</strong> Ambas partes manifiestan su plena conformidad con los términos y condiciones del presente contrato, el cual se firma en la localidad de Cazadero, el día ${fecha}.</div>
    <div class="firmas">
      <div class="firma-bloque">${firmaImg}<div class="linea">${nombreCompleto}<br/><em>El Socio</em></div></div>
      <div class="firma-bloque"><div style="height:80px;"></div><div class="linea">Representante Legal<br/><em>Asociación Pozo de Agua Cazadero</em></div></div>
    </div>
    <p style="margin-top:32px; font-size:8.5pt; color:#888; text-align:center;">Documento generado por el sistema Hydra · ${new Date().toLocaleString("es-MX")}</p>
  </div>
</body>
</html>`;
}

// ─── Componente principal ──────────────────────────────────────────────────────
export default function VerContratoModal({ contrato, onClose, onSuccess }: VerContratoModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError]   = useState<string | null>(null);
  const [isPending, startTransition]    = useTransition();

  // ── Secciones activas ──
  const [seccion, setSeccion] = useState<"datos" | "lectura" | "pdf" | null>("datos");
  function toggleSeccion(s: "datos" | "lectura" | "pdf") {
    setSeccion(prev => prev === s ? null : s);
  }

  // ── Verificación de lectura inicial ──
  const [lecturaVerificada, setLecturaVerificada] = useState<boolean | null>(null);
  const [nuevaLectura, setNuevaLectura]           = useState("");
  const [lecturaError, setLecturaError]           = useState<string | null>(null);
  const [lecturaGuardada, setLecturaGuardada]     = useState(false);
  const [guardandoLectura, setGuardandoLectura]   = useState(false);

  const handleGuardarLectura = useCallback(async () => {
    if (!contrato) return;
    const val = nuevaLectura.trim();
    if (!val || isNaN(Number(val)) || Number(val) < 0) {
      setLecturaError("Ingresa un número válido mayor o igual a 0.");
      return;
    }
    setLecturaError(null);
    setGuardandoLectura(true);
    const result = await actualizarLecturaInicial(contrato.id, val);
    setGuardandoLectura(false);
    if (result.success) {
      setLecturaGuardada(true);
      setLecturaVerificada(true);
      onSuccess();
    } else {
      setLecturaError(result.error ?? "Error al guardar.");
    }
  }, [contrato, nuevaLectura, onSuccess]);

  const handleImprimirPdf = useCallback(() => {
    if (!contrato) return;
    const html = generarHtmlContrato(contrato);
    const win = window.open("", "_blank", "width=900,height=700");
    if (win) { win.document.write(html); win.document.close(); }
  }, [contrato]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(e.target.files?.[0] ?? null);
    setUploadError(null);
  }, []);

  const handleSubirPdf = useCallback(() => {
    if (!contrato || !selectedFile) return;
    const formData = new FormData();
    formData.append("pdf_firmado", selectedFile);
    startTransition(async () => {
      const result = await subirPdfFirmado(contrato.id, formData);
      if (result.success) {
        notify.created("PDF firmado cargado correctamente");
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        onSuccess();
        onClose();
      } else {
        setUploadError(result.error ?? "Error al subir el archivo.");
      }
    });
  }, [contrato, selectedFile, onSuccess, onClose]);

  if (!contrato) return null;

  const fecha = new Date(contrato.created_at).toLocaleDateString("es-MX", {
    day: "numeric", month: "long", year: "numeric",
  });
  const nombreCompleto = contrato.citizen
    ? `${contrato.citizen.nombre} ${contrato.citizen.apellidos}`
    : "—";
  const ini = contrato.citizen
    ? `${contrato.citizen.nombre?.[0] ?? ""}${contrato.citizen.apellidos?.[0] ?? ""}`.toUpperCase()
    : "?";
  const tienePdfFirmado    = Boolean(contrato.contrato_pdf_url);
  const necesitaLectura    = contrato.medidor && Number(contrato.medidor.lectura_inicial) === 0;
  const lecturaResuelta    = !necesitaLectura || lecturaVerificada !== null;

  return (
    <ModalBackdrop>
      <ModalPanel size="xl">
        <ModalAccentBar />
        <ModalHeader
          icon="description"
          title="Contrato"
          subtitle={contrato.numero_contrato}
          onClose={onClose}
          disabled={isPending}
        />

        {/* ── Hero: citizen + estado ── */}
        <div className="px-4 sm:px-6 py-4 flex items-center gap-4
          border-b border-slate-100 dark:border-white/[0.06]
          bg-gradient-to-r from-slate-50 to-white dark:from-white/[0.02] dark:to-transparent">

          {/* Avatar */}
          <div className="h-14 w-14 shrink-0 flex items-center justify-center rounded-2xl
            bg-gradient-to-br from-[#0A4F6F] to-[#1592AB] shadow-md shadow-cyan-500/20
            text-white font-black text-lg select-none">
            {ini}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-bold text-slate-900 dark:text-white leading-snug break-words">
              {nombreCompleto}
            </p>
            <div className="flex items-center gap-2 flex-wrap mt-1">
              {contrato.citizen?.folio && (
                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                  {contrato.citizen.folio}
                </span>
              )}
              <EstadoBadge estado={contrato.estado} />
              {tienePdfFirmado && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold
                  bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 ring-1 ring-emerald-300/40">
                  <span className="material-symbols-outlined text-[11px]">verified</span>
                  Firmado
                </span>
              )}
              {necesitaLectura && !lecturaResuelta && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold
                  bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 ring-1 ring-amber-300/40">
                  <span className="material-symbols-outlined text-[11px]">speed</span>
                  Lectura pendiente
                </span>
              )}
            </div>
          </div>

          {/* Fecha */}
          <div className="hidden sm:flex flex-col items-end shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Fecha</p>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mt-0.5">{fecha}</p>
          </div>
        </div>

        {/* ── Secciones ── */}
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">

          {/* ── Sección: Datos del contrato ── */}
          <div>
            <SectionHeader
              icon="description" title="Datos del contrato"
              accent="blue" active={seccion === "datos"}
              onToggle={() => toggleSeccion("datos")}
            />
            {seccion === "datos" && (
              <div className="px-4 sm:px-6 pb-5 pt-1 space-y-4">

                {/* Dirección */}
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08]
                  bg-slate-50/60 dark:bg-white/[0.02] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">
                    Dirección de suministro
                  </p>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {contrato.direccion_suministro}
                  </p>
                  {contrato.latitud && contrato.longitud && (
                    <p className="text-[11px] text-slate-400 mt-1 font-mono">
                      {contrato.latitud.toFixed(6)}, {contrato.longitud.toFixed(6)}
                    </p>
                  )}
                </div>

                {/* Grid de campos */}
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <Field label="Número de contrato" value={contrato.numero_contrato} />
                  <Field label="CURP del socio" value={contrato.citizen?.curp} mono />
                  <Field label="Teléfono" value={contrato.citizen?.telefono} />
                  <Field label="Folio" value={contrato.citizen?.folio} mono />
                </dl>

                {/* Medidor */}
                {contrato.medidor && (
                  <div className="rounded-xl border border-cyan-200 dark:border-cyan-700/30
                    bg-cyan-50/60 dark:bg-cyan-950/10 px-4 py-3 flex items-center gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl
                      bg-cyan-100 dark:bg-cyan-500/15 ring-1 ring-cyan-300/60 dark:ring-cyan-500/25">
                      <span className="material-symbols-outlined text-[18px] text-cyan-600 dark:text-cyan-400">speed</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-500 mb-0.5">
                        Medidor
                      </p>
                      <p className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {contrato.medidor.numero_serie}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-0.5">
                        Lectura inicial
                      </p>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        {lecturaGuardada ? nuevaLectura : contrato.medidor.lectura_inicial}
                        <span className="text-xs font-normal text-slate-400 ml-1">m³</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* Firma digital */}
                {contrato.firma_url && (
                  <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                    <span className="material-symbols-outlined text-[15px]">draw</span>
                    Firma digital capturada — se incluirá en el PDF
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Sección: Verificar lectura inicial (solo si = 0) ── */}
          {necesitaLectura && (
            <div>
              <SectionHeader
                icon="speed"
                title="Verificar lectura inicial"
                accent="amber"
                active={seccion === "lectura"}
                onToggle={() => toggleSeccion("lectura")}
                badge={lecturaResuelta ? "✓" : "Pendiente"}
              />
              {seccion === "lectura" && (
                <div className="px-4 sm:px-6 pb-5 pt-1">
                  {lecturaGuardada ? (
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-200 dark:border-emerald-700/40
                      bg-emerald-50 dark:bg-emerald-950/20 px-4 py-3">
                      <span className="material-symbols-outlined text-[20px] text-emerald-600 dark:text-emerald-400 shrink-0">check_circle</span>
                      <div>
                        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Lectura inicial actualizada</p>
                        <p className="text-xs text-emerald-700/70 dark:text-emerald-400/60 mt-0.5">
                          Nueva lectura: <span className="font-bold">{nuevaLectura} m³</span>
                        </p>
                      </div>
                    </div>
                  ) : lecturaVerificada === true ? (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08]
                      bg-slate-50 dark:bg-white/[0.02] px-4 py-3">
                      <span className="material-symbols-outlined text-[20px] text-slate-400 shrink-0">check</span>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Lectura confirmada en <span className="font-bold text-slate-800 dark:text-slate-200">0 m³</span> — sin cambios necesarios.
                      </p>
                    </div>
                  ) : lecturaVerificada === false ? (
                    <div className="rounded-xl border border-amber-200 dark:border-amber-700/40
                      bg-amber-50 dark:bg-amber-950/20 p-4 space-y-3">
                      <div className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">edit</span>
                        <div>
                          <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Corregir lectura inicial</p>
                          <p className="text-xs text-amber-700/70 dark:text-amber-400/60 mt-0.5">
                            Ingresa la lectura real del medidor <span className="font-mono font-semibold">{contrato.medidor?.numero_serie}</span>:
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <input
                            type="number" min="0" step="0.01"
                            value={nuevaLectura}
                            onChange={(e) => { setNuevaLectura(e.target.value); setLecturaError(null); }}
                            placeholder="Ej: 12.50"
                            className="w-full rounded-lg border border-amber-300 dark:border-amber-700/60
                              bg-white dark:bg-white/[0.06] px-3 py-2 text-sm text-slate-900 dark:text-slate-100
                              placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/40
                              focus:border-amber-400 transition-all"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium">m³</span>
                        </div>
                        <button
                          onClick={handleGuardarLectura}
                          disabled={guardandoLectura || !nuevaLectura}
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold
                            bg-amber-500 hover:bg-amber-600 text-white disabled:opacity-50 transition-colors shrink-0"
                        >
                          {guardandoLectura
                            ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                            : <span className="material-symbols-outlined text-[16px]">save</span>}
                          Guardar
                        </button>
                        <button
                          onClick={() => { setLecturaVerificada(null); setNuevaLectura(""); setLecturaError(null); }}
                          className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors px-1 shrink-0"
                        >
                          Cancelar
                        </button>
                      </div>
                      {lecturaError && (
                        <p className="text-xs text-red-500 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]">error</span>
                          {lecturaError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-blue-200 dark:border-blue-700/40
                      bg-blue-50 dark:bg-blue-950/20 p-4">
                      <div className="flex items-start gap-3 mb-4">
                        <span className="material-symbols-outlined text-[22px] text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">speed</span>
                        <div>
                          <p className="text-sm font-semibold text-blue-900 dark:text-blue-200">¿El medidor realmente marca 0 m³?</p>
                          <p className="text-xs text-blue-700 dark:text-blue-400 mt-0.5">
                            Medidor <span className="font-mono font-semibold">{contrato.medidor?.numero_serie}</span> —
                            fue importado como <span className="font-semibold">0 m³</span>. Si el medidor tiene una lectura diferente, actualízala.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setLecturaVerificada(true)}
                          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg text-xs font-semibold
                            bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                        >
                          <span className="material-symbols-outlined text-[14px]">check</span>
                          Sí, marca 0 m³
                        </button>
                        <button
                          onClick={() => setLecturaVerificada(false)}
                          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg text-xs font-semibold
                            bg-white dark:bg-white/[0.08] border border-blue-300 dark:border-blue-600/50
                            text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[14px]">edit</span>
                          No, tiene otra lectura
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Sección: PDF ── */}
          <div>
            <SectionHeader
              icon="picture_as_pdf" title="Contrato PDF"
              accent={tienePdfFirmado ? "emerald" : "violet"}
              active={seccion === "pdf"}
              onToggle={() => toggleSeccion("pdf")}
              badge={tienePdfFirmado ? "Firmado" : "Pendiente"}
            />
            {seccion === "pdf" && (
              <div className="px-4 sm:px-6 pb-5 pt-1 space-y-4">

                {/* Generar PDF */}
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08]
                  bg-slate-50/60 dark:bg-white/[0.02] p-4">
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                    Genera el contrato imprimible. Desde el navegador puedes guardarlo como PDF y entregarlo al socio para su firma física.
                  </p>
                  {contrato.firma_url && (
                    <div className="flex items-center gap-2 mb-3 text-xs text-emerald-600 dark:text-emerald-400">
                      <span className="material-symbols-outlined text-[15px]">draw</span>
                      Se incluirá la firma digital capturada al registro.
                    </div>
                  )}
                  <Button onClick={handleImprimirPdf} variant="outline" className="gap-2">
                    <span className="material-symbols-outlined text-[16px]">print</span>
                    Imprimir / Descargar PDF
                  </Button>
                </div>

                {/* Estado PDF firmado */}
                {tienePdfFirmado ? (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/40
                    bg-emerald-50 dark:bg-emerald-950/20 p-4 flex items-start gap-3">
                    <span className="material-symbols-outlined text-[22px] text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">verified</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">PDF firmado cargado</p>
                      <a href={contrato.contrato_pdf_url!} target="_blank" rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 underline underline-offset-2">
                        Ver PDF firmado
                        <span className="material-symbols-outlined text-[12px]">open_in_new</span>
                      </a>
                      <p className="mt-2 text-xs text-emerald-700/70 dark:text-emerald-400/60">
                        Puedes reemplazarlo cargando uno nuevo:
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-800/40
                    bg-amber-50 dark:bg-amber-950/20 p-3 flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
                    <span className="material-symbols-outlined text-[18px] shrink-0">warning</span>
                    Pendiente — el socio aún no ha devuelto el contrato firmado.
                  </div>
                )}

                {/* Drop zone */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      setSelectedFile(file);
                      setUploadError(null);
                      if (fileInputRef.current) {
                        const dt = new DataTransfer();
                        dt.items.add(file);
                        fileInputRef.current.files = dt.files;
                      }
                    }
                  }}
                  className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-colors
                    ${selectedFile
                      ? "border-blue-400 bg-blue-50 dark:border-blue-600/50 dark:bg-blue-950/20"
                      : "border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 bg-slate-50 dark:bg-white/[0.02]"
                    }`}
                >
                  {selectedFile ? (
                    <div className="flex items-center justify-center gap-3">
                      <span className="material-symbols-outlined text-[32px] text-red-500">picture_as_pdf</span>
                      <div className="text-left">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">{selectedFile.name}</p>
                        <p className="text-xs text-slate-500">{(selectedFile.size / 1024).toFixed(1)} KB · PDF</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[32px] text-slate-300 dark:text-slate-600">upload_file</span>
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-blue-500">Haz clic</span> o arrastra el PDF firmado aquí
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Solo archivos PDF</p>
                    </>
                  )}
                </div>

                <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="hidden" />

                {uploadError && <Alert variant="error">{uploadError}</Alert>}

                {selectedFile && (
                  <div className="flex items-center gap-3">
                    <Button onClick={handleSubirPdf} isLoading={isPending} disabled={isPending} className="gap-2">
                      <span className="material-symbols-outlined text-[16px]">upload</span>
                      Cargar PDF firmado
                    </Button>
                    <button type="button"
                      onClick={() => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-4 border-t border-slate-100 dark:border-white/[0.06]">
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cerrar
          </Button>
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
