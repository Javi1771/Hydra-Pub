"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader } from "@/components/ui/modal";
import { SectionDivider } from "@/components/ui/section-divider";
import { Alert } from "@/components/ui/alert";
import { subirPdfFirmado, type ContratoDetalle } from "./actions";

interface VerContratoModalProps {
  contrato: ContratoDetalle | null;
  onClose: () => void;
  onSuccess: () => void;
}

// ── Genera el HTML del contrato para impresión ──────────────────────────────

function generarHtmlContrato(c: ContratoDetalle): string {
  const fecha = new Date(c.created_at).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const nombreCompleto = c.citizen
    ? `${c.citizen.nombre} ${c.citizen.apellidos}`
    : "—";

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

    /* Header */
    .header { text-align:center; border-bottom: 2px solid #1a4f6f; padding-bottom: 14px; margin-bottom: 18px; }
    .header h1 { font-size: 13pt; text-transform: uppercase; letter-spacing: .05em; color: #1a4f6f; }
    .header p  { font-size: 9pt; color: #555; margin-top: 2px; }

    /* Número de contrato */
    .contrato-num { text-align: right; font-size: 9.5pt; color:#555; margin-bottom: 14px; }
    .contrato-num strong { color:#1a4f6f; }

    /* Secciones */
    h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: .04em;
         color:#1a4f6f; border-bottom: 1px solid #1a4f6f; padding-bottom: 3px;
         margin: 18px 0 10px; }

    /* Tabla de datos */
    .datos-table { width:100%; border-collapse: collapse; font-size:10.5pt; }
    .datos-table td { padding: 4px 6px; vertical-align: top; }
    .datos-table td:first-child { width:42%; font-weight: bold; color:#333; }

    /* Cláusulas */
    .clausula { margin-bottom: 10px; font-size: 10.5pt; text-align: justify; }
    .clausula strong { font-size: 10.5pt; }

    /* Firmas */
    .firmas { margin-top: 40px; display: flex; justify-content: space-between; }
    .firma-bloque { text-align: center; width: 45%; }
    .firma-bloque .linea { border-top: 1px solid #111; margin-top: 6px; padding-top: 4px; font-size: 9.5pt; }

    /* No print: botones */
    @media print {
      .no-print { display: none !important; }
      body { font-size: 10.5pt; }
    }
    @media screen {
      body { max-width: 800px; margin: 0 auto; padding: 32px 24px; background: #f5f5f5; }
      .contrato-wrap { background:#fff; padding:36px 48px; box-shadow: 0 2px 12px rgba(0,0,0,.15); }
    }

    /* Print button */
    .print-bar { position: sticky; top:0; background:#1a4f6f; color:#fff; padding: 10px 20px;
                 display:flex; align-items:center; justify-content:space-between; margin-bottom:24px;
                 border-radius: 6px; }
    .print-bar span { font-family: Arial, sans-serif; font-size: 13px; }
    .btn-print { background:#fff; color:#1a4f6f; border:none; padding: 7px 18px;
                 border-radius:4px; font-size:13px; font-weight:600; cursor:pointer; font-family:Arial,sans-serif; }
    .btn-print:hover { background:#e8f4fb; }
  </style>
</head>
<body>
  <div class="no-print print-bar">
    <span>Vista previa del contrato — use el botón para imprimir o guardar como PDF</span>
    <button class="btn-print" onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>
  </div>

  <div class="contrato-wrap">
    <!-- Encabezado -->
    <div class="header">
      <h1>Asociación Civil del Pozo de Agua Cazadero</h1>
      <p>Contrato de Suministro de Agua Potable</p>
    </div>

    <div class="contrato-num">
      Contrato N°: <strong>${c.numero_contrato}</strong> &nbsp;|&nbsp; Fecha: ${fecha}
    </div>

    <!-- Datos del Socio -->
    <h2>I. Datos del Socio</h2>
    <table class="datos-table">
      <tr><td>Nombre completo:</td><td>${nombreCompleto}</td></tr>
      <tr><td>Folio de socio:</td><td>${c.citizen?.folio ?? "—"}</td></tr>
      <tr><td>CURP:</td><td>${c.citizen?.curp ?? "—"}</td></tr>
      <tr><td>Teléfono:</td><td>${c.citizen?.telefono ?? "—"}</td></tr>
    </table>

    <!-- Datos del Servicio -->
    <h2>II. Datos del Servicio</h2>
    <table class="datos-table">
      <tr><td>Dirección de suministro:</td><td>${c.direccion_suministro}</td></tr>
      ${c.latitud && c.longitud ? `<tr><td>Coordenadas GPS:</td><td>${c.latitud.toFixed(6)}, ${c.longitud.toFixed(6)}</td></tr>` : ""}
      <tr><td>No. de serie del medidor:</td><td>${c.medidor?.numero_serie ?? "—"}</td></tr>
      <tr><td>Lectura inicial:</td><td>${c.medidor?.lectura_inicial ?? "0"} m³</td></tr>
    </table>

    <!-- Cláusulas -->
    <h2>III. Cláusulas del Contrato</h2>

    <div class="clausula"><strong>PRIMERA. OBJETO.</strong> La Asociación Civil del Pozo de Agua Cazadero, en lo sucesivo "LA ASOCIACIÓN", se obliga a suministrar agua potable al SOCIO identificado en el apartado I de este instrumento, en el domicilio señalado como dirección de suministro, conforme a las disposiciones del presente contrato y el reglamento interno vigente.</div>

    <div class="clausula"><strong>SEGUNDA. VIGENCIA.</strong> El presente contrato tendrá vigencia indefinida a partir de la fecha de su firma, y podrá ser rescindido por cualquiera de las partes mediante aviso por escrito con al menos treinta (30) días naturales de anticipación.</div>

    <div class="clausula"><strong>TERCERA. MEDIDOR.</strong> El SOCIO acepta que se le ha instalado el medidor con número de serie indicado en el apartado II, el cual es propiedad de LA ASOCIACIÓN. El SOCIO es responsable de su custodia y deberá reportar cualquier anomalía, daño o robo. Queda estrictamente prohibida la manipulación o extracción del medidor sin autorización.</div>

    <div class="clausula"><strong>CUARTA. CUOTAS Y PAGOS.</strong> El SOCIO se obliga a cubrir puntualmente las cuotas que determine la asamblea general de socios, así como los conceptos de cargo vigentes (consumo, mantenimiento, servicios especiales, etc.). Los pagos deberán realizarse dentro de los plazos establecidos por LA ASOCIACIÓN. El incumplimiento podrá derivar en la suspensión temporal o definitiva del servicio.</div>

    <div class="clausula"><strong>QUINTA. USO RACIONAL DEL AGUA.</strong> El SOCIO se compromete a hacer un uso responsable y racional del agua, evitando fugas, desperdicios o destinos distintos al consumo doméstico, salvo autorización expresa de LA ASOCIACIÓN.</div>

    <div class="clausula"><strong>SEXTA. SUSPENSIÓN DEL SERVICIO.</strong> LA ASOCIACIÓN podrá suspender el servicio sin responsabilidad en casos de: (a) falta de pago de dos o más cuotas consecutivas; (b) daño o manipulación del medidor; (c) uso no autorizado del suministro; (d) incumplimiento de cualquier disposición del reglamento interno.</div>

    <div class="clausula"><strong>SÉPTIMA. DERECHOS DEL SOCIO.</strong> El SOCIO tendrá derecho a: (a) recibir el servicio de agua potable de manera continua y en las condiciones acordadas; (b) participar con voz y voto en las asambleas generales; (c) solicitar revisión de su medidor ante discrepancia en lecturas; (d) conocer los estados de cuenta y recibos de pago correspondientes.</div>

    <div class="clausula"><strong>OCTAVA. CONFORMIDAD.</strong> Ambas partes manifiestan su plena conformidad con los términos y condiciones del presente contrato, el cual se firma en la localidad de Cazadero, el día ${fecha}.</div>

    <!-- Firmas -->
    <div class="firmas">
      <div class="firma-bloque">
        ${firmaImg}
        <div class="linea">
          ${nombreCompleto}<br/>
          <em>El Socio</em>
        </div>
      </div>
      <div class="firma-bloque">
        <div style="height:80px;"></div>
        <div class="linea">
          Representante Legal<br/>
          <em>Asociación Pozo de Agua Cazadero</em>
        </div>
      </div>
    </div>

    <p style="margin-top:32px; font-size:8.5pt; color:#888; text-align:center;">
      Documento generado por el sistema Hydra · ${new Date().toLocaleString("es-MX")}
    </p>
  </div>
</body>
</html>`;
}

// ── Componente principal ────────────────────────────────────────────────────

export default function VerContratoModal({
  contrato,
  onClose,
  onSuccess,
}: VerContratoModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleImprimirPdf = useCallback(() => {
    if (!contrato) return;
    const html = generarHtmlContrato(contrato);
    const win = window.open("", "_blank", "width=900,height=700");
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  }, [contrato]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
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
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const nombreCompleto = contrato.citizen
    ? `${contrato.citizen.nombre} ${contrato.citizen.apellidos}`
    : "—";

  const tienePdfFirmado = Boolean(contrato.contrato_pdf_url);

  return (
    <ModalBackdrop>
      <ModalPanel size="xl">
        <ModalAccentBar />
        <ModalHeader
          icon="picture_as_pdf"
          title="Contrato"
          subtitle={contrato.numero_contrato}
          onClose={onClose}
          disabled={isPending}
        />

        <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-6">
          {/* ── Datos del contrato ── */}
          <section className="space-y-3">
            <SectionDivider icon="description" label="Datos del contrato" />
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Número</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{contrato.numero_contrato}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Fecha</dt>
                <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{fecha}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Socio</dt>
                <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{nombreCompleto}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">CURP</dt>
                <dd className="mt-0.5 font-mono text-xs text-slate-600 dark:text-slate-400">{contrato.citizen?.curp ?? "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Dirección de suministro</dt>
                <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{contrato.direccion_suministro}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Medidor</dt>
                <dd className="mt-0.5 font-mono text-xs text-slate-600 dark:text-slate-400">{contrato.medidor?.numero_serie ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Lectura inicial</dt>
                <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{contrato.medidor?.lectura_inicial ?? "0"} m³</dd>
              </div>
            </dl>
          </section>

          {/* ── Generar PDF ── */}
          <section className="space-y-3">
            <SectionDivider icon="print" label="Generar contrato en PDF" />
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] p-4">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                Genera el contrato en formato imprimible. Desde el navegador podrás guardarlo como PDF,
                imprimirlo y entregarlo al socio para su firma física.
              </p>
              {contrato.firma_url && (
                <div className="flex items-center gap-2 mb-3 text-xs text-emerald-600 dark:text-emerald-400">
                  <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>Se incluirá la firma digital capturada al momento del registro.</span>
                </div>
              )}
              <Button onClick={handleImprimirPdf} className="gap-2">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z" />
                </svg>
                Imprimir / Descargar PDF
              </Button>
            </div>
          </section>

          {/* ── Estado PDF firmado ── */}
          <section className="space-y-3">
            <SectionDivider icon="upload_file" label="PDF firmado por el socio" />

            {tienePdfFirmado ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/20 p-4 flex items-start gap-3">
                <svg className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">PDF firmado cargado</p>
                  <a
                    href={contrato.contrato_pdf_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 underline underline-offset-2"
                  >
                    Ver PDF firmado
                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  </a>
                  <p className="mt-2 text-xs text-emerald-700/70 dark:text-emerald-400/60">
                    Puedes reemplazar el PDF cargando uno nuevo:
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/20 p-3 flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
                <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                Pendiente — el socio aún no ha devuelto el contrato firmado.
              </div>
            )}

            {/* Upload area */}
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
                  <svg className="h-8 w-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                  </svg>
                  <div className="text-left">
                    <p className="text-sm font-medium text-slate-800 dark:text-white">{selectedFile.name}</p>
                    <p className="text-xs text-slate-500">{(selectedFile.size / 1024).toFixed(1)} KB · PDF</p>
                  </div>
                </div>
              ) : (
                <>
                  <svg className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                  </svg>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-blue-500">Haz clic</span> o arrastra el PDF firmado aquí
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Solo archivos PDF</p>
                </>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />

            {uploadError && (
              <Alert variant="error">{uploadError}</Alert>
            )}

            {selectedFile && (
              <div className="flex items-center gap-3">
                <Button
                  onClick={handleSubirPdf}
                  isLoading={isPending}
                  disabled={isPending}
                  className="gap-2"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                  </svg>
                  Cargar PDF firmado
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                >
                  Cancelar
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end -mx-0 px-6 py-4 border-t border-slate-100 dark:border-white/[0.06]">
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cerrar
          </Button>
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
