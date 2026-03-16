/**
 * lib/pdf/generar-recibos.ts
 *
 * Utilidad CLIENT-SIDE para generar el PDF de recibos de agua.
 * Usa una plantilla RECIBO.pdf ubicada en /public/RECIBO.pdf.
 * Cada página = 1 recibo impreso dos veces (lado izquierdo = copia del socio,
 * lado derecho = talón de cobro).
 *
 * Dependencia: pdf-lib (npm install pdf-lib)
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import type { DatosPDFRecibo, ConfigPagoPDF } from "@/types/finance";

// ─── Configuración de campos ──────────────────────────────────────────────────
// Las coordenadas son exactamente las del sistema anterior (sistema de referencia
// pdf-lib: origen en esquina inferior-izquierda).

interface CampoPDF {
  nombre: keyof DatosPDFReciboStr;
  x: number;
  y: number;
  size: number;
  bold: boolean;
  color?: string;
  maxWidth?: number;
}

// Versión de DatosPDFRecibo con todos los valores ya convertidos a string
interface DatosPDFReciboStr {
  mesFacturacion:  string;
  numeroMedidor:   string;
  nombre:          string;
  direccion:       string;
  lecturaAnterior: string;
  lecturaActual:   string;
  consumoM3:       string;
  consumoActual:   string;
  adeudoAnterior:  string;
  recargos:        string;
  extras:          string;
  faltaAsamblea:   string;
  drenaje:         string;
  totalAPagar:     string;
  nota:            string;
  periodoInicio:   string;
  periodoFin:      string;
  fechaPago1:      string;
  horarios1:       string;
  fechaPago2:      string;
  horarios2:       string;
}

const CAMPOS: CampoPDF[] = [
  // Header
  { nombre: "mesFacturacion",  x: 114, y: 787, size: 14, bold: true  },  // Izquierda
  { nombre: "mesFacturacion",  x: 401, y: 788, size: 14, bold: true  },  // Derecha

  { nombre: "numeroMedidor",   x: 240, y: 772, size: 12, bold: true  },
  { nombre: "numeroMedidor",   x: 525, y: 773, size: 12, bold: true  },

  // Información del cliente
  { nombre: "nombre",          x: 126, y: 760, size: 8,  bold: true  },
  { nombre: "nombre",          x: 412, y: 761, size: 8,  bold: true  },

  { nombre: "direccion",       x: 126, y: 745, size: 8,  bold: true  },
  { nombre: "direccion",       x: 412, y: 746, size: 8,  bold: true  },

  { nombre: "numeroMedidor",   x: 198, y: 733, size: 7,  bold: true  },
  { nombre: "numeroMedidor",   x: 483, y: 734, size: 7,  bold: true  },

  // Lecturas
  { nombre: "lecturaAnterior", x: 130, y: 717, size: 10, bold: true  },
  { nombre: "lecturaAnterior", x: 416, y: 718, size: 10, bold: true  },

  { nombre: "lecturaActual",   x: 240, y: 717, size: 10, bold: true  },
  { nombre: "lecturaActual",   x: 525, y: 718, size: 10, bold: true  },

  { nombre: "consumoM3",       x: 194, y: 695, size: 12, bold: true  },
  { nombre: "consumoM3",       x: 474, y: 696, size: 12, bold: true  },

  // Conceptos y montos
  { nombre: "consumoActual",   x: 133, y: 668, size: 11, bold: false },
  { nombre: "consumoActual",   x: 420, y: 669, size: 11, bold: false },

  { nombre: "adeudoAnterior",  x: 133, y: 654, size: 11, bold: false },
  { nombre: "adeudoAnterior",  x: 420, y: 655, size: 11, bold: false },

  { nombre: "recargos",        x: 133, y: 640, size: 11, bold: false },
  { nombre: "recargos",        x: 420, y: 641, size: 11, bold: false },

  { nombre: "extras",          x: 133, y: 629, size: 9,  bold: false },
  { nombre: "extras",          x: 420, y: 630, size: 9,  bold: false },

  { nombre: "faltaAsamblea",   x: 133, y: 618, size: 9,  bold: false },
  { nombre: "faltaAsamblea",   x: 420, y: 620, size: 9,  bold: false },

  { nombre: "drenaje",         x: 133, y: 605, size: 10, bold: false },
  { nombre: "drenaje",         x: 420, y: 607, size: 10, bold: false },

  { nombre: "totalAPagar",     x: 200, y: 584, size: 14, bold: true, color: "#008000" },
  { nombre: "totalAPagar",     x: 485, y: 586, size: 14, bold: true, color: "#008000" },

  // Nota
  { nombre: "nota",            x: 127, y: 569, size: 8,  bold: false, maxWidth: 152 },
  { nombre: "nota",            x: 412, y: 571, size: 8,  bold: false, maxWidth: 152 },

  // Periodo y fechas
  { nombre: "periodoInicio",   x: 128, y: 534, size: 8,  bold: false },
  { nombre: "periodoInicio",   x: 413, y: 536, size: 8,  bold: false },

  { nombre: "periodoFin",      x: 240, y: 534, size: 8,  bold: false },
  { nombre: "periodoFin",      x: 525, y: 536, size: 8,  bold: false },

  { nombre: "fechaPago1",      x: 128, y: 522, size: 9,  bold: true  },
  { nombre: "fechaPago1",      x: 413, y: 524, size: 9,  bold: true  },

  { nombre: "horarios1",       x: 128, y: 511, size: 8,  bold: false },
  { nombre: "horarios1",       x: 413, y: 513, size: 8,  bold: false },

  { nombre: "fechaPago2",      x: 128, y: 498, size: 9,  bold: true  },
  { nombre: "fechaPago2",      x: 413, y: 500, size: 9,  bold: true  },

  { nombre: "horarios2",       x: 128, y: 487, size: 8,  bold: false },
  { nombre: "horarios2",       x: 413, y: 489, size: 8,  bold: false },
];

// ─── Helper: hex → rgb ───────────────────────────────────────────────────────

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return rgb(
    parseInt(h.substring(0, 2), 16) / 255,
    parseInt(h.substring(2, 4), 16) / 255,
    parseInt(h.substring(4, 6), 16) / 255,
  );
}

// ─── Helper: número → string con guión si es cero ────────────────────────────

function montoStr(value: number): string {
  return value > 0 ? value.toFixed(2) : "-";
}

// ─── Función principal ────────────────────────────────────────────────────────

/**
 * Genera un PDF multi-página con todos los recibos y lo abre en nueva pestaña.
 * Cada página = 1 recibo (impreso dos veces: izquierda y derecha).
 *
 * @param recibos  - Datos de cada recibo (resultado de obtenerDatosParaPDF)
 * @param config   - Fechas/horarios de pago ingresados por el admin
 */
export async function generarRecibosPDF(
  recibos: DatosPDFRecibo[],
  config: ConfigPagoPDF,
): Promise<void> {
  if (!recibos.length) throw new Error("No hay recibos para generar.");

  // Cargar plantilla desde /public/RECIBO.pdf
  const plantillaRes = await fetch("/RECIBO.pdf");
  if (!plantillaRes.ok) {
    throw new Error(
      "No se pudo cargar la plantilla /public/RECIBO.pdf. " +
      "Asegúrate de que el archivo existe en la carpeta public/."
    );
  }
  const plantillaBytes = await plantillaRes.arrayBuffer();

  // Documento final
  const pdfFinal = await PDFDocument.create();
  const fontNormal = await pdfFinal.embedFont(StandardFonts.Helvetica);
  const fontBold   = await pdfFinal.embedFont(StandardFonts.HelveticaBold);

  for (const recibo of recibos) {
    // Convertir todos los valores a string para el mapa de campos
    const datos: DatosPDFReciboStr = {
      mesFacturacion:  recibo.mesFacturacion,
      numeroMedidor:   recibo.numeroMedidor,
      nombre:          recibo.nombre,
      direccion:       recibo.direccion,
      lecturaAnterior: String(recibo.lecturaAnterior),
      lecturaActual:   String(recibo.lecturaActual),
      consumoM3:       `${recibo.consumo} M³`,
      consumoActual:   montoStr(recibo.consumoActual),
      adeudoAnterior:  montoStr(recibo.adeudoAnterior),
      recargos:        montoStr(recibo.recargos),
      extras:          montoStr(recibo.extras),
      faltaAsamblea:   montoStr(recibo.faltaAsamblea),
      drenaje:         montoStr(recibo.drenaje),
      totalAPagar:     recibo.total.toFixed(2),
      nota:            recibo.nota,
      periodoInicio:   config.periodoInicio,
      periodoFin:      config.periodoFin,
      fechaPago1:      config.fechaPago1,
      horarios1:       config.horarios1,
      fechaPago2:      config.fechaPago2,
      horarios2:       config.horarios2,
    };

    // Generar QR con el recibo_id para escanear en caja
    const qrDataUrl = await QRCode.toDataURL(recibo.recibo_id, {
      width: 120,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#FFFFFF" },
    });
    const qrBase64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
    const qrBytes  = Uint8Array.from(atob(qrBase64), (c) => c.charCodeAt(0));

    // Copiar la página de la plantilla al documento final
    const plantillaPDF  = await PDFDocument.load(plantillaBytes);
    const [pagina]      = await pdfFinal.copyPages(plantillaPDF, [0]);

    // Insertar QR en ambos lados del recibo (izquierdo=copia socio, derecho=talón)
    const qrImg  = await pdfFinal.embedPng(qrBytes);
    const qrSize = 58;
    pagina.drawImage(qrImg, { x: 38,  y: 472, width: qrSize, height: qrSize });
    pagina.drawImage(qrImg, { x: 325, y: 472, width: qrSize, height: qrSize });

    // Dibujar cada campo
    for (const campo of CAMPOS) {
      const texto = datos[campo.nombre] ?? "";
      if (!texto || texto === "-") continue;

      const font  = campo.bold ? fontBold : fontNormal;
      const color = campo.color ? hexToRgb(campo.color) : rgb(0, 0, 0);

      pagina.drawText(texto, {
        x:          campo.x,
        y:          campo.y,
        size:       campo.size,
        font,
        color,
        maxWidth:   campo.maxWidth,
        lineHeight: campo.nombre === "nota" ? campo.size * 1.1 : undefined,
      });
    }

    pdfFinal.addPage(pagina);
  }

  // Serializar y abrir en nueva pestaña
  const pdfBytes = await pdfFinal.save();
  const blob     = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  const url      = URL.createObjectURL(blob);

  const ventana = window.open(url, "_blank");
  if (ventana) {
    ventana.onload = () => { setTimeout(() => ventana.print(), 500); };
  }

  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
