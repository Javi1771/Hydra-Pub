/**
 * src/utils/generarRecibosPDF.ts
 * Generador de recibos basado en coordenadas de diseño validadas.
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import type { DatosPDFRecibo, ConfigPagoPDF } from "@/types/finance";

interface CampoConfig {
  nombre:    string;
  x:         number;
  y:         number;
  size:      number;
  bold:      boolean;
  color?:    string;
  maxWidth?: number;
}

//* Coordenadas exactas del diseño validado
const configuracionCampos: CampoConfig[] = [
  // Header
  { nombre: "mesFacturacion", x: 104, y: 787, size: 14, bold: true },
  { nombre: "mesFacturacion", x: 391, y: 788, size: 14, bold: true },
  { nombre: "numeroMedidor",  x: 240, y: 773.5, size: 9, bold: true },
  { nombre: "numeroMedidor",  x: 525, y: 775, size: 9, bold: true },

  // Información del cliente
  { nombre: "nombre",         x: 126, y: 760, size: 8,  bold: true },
  { nombre: "nombre",         x: 412, y: 761, size: 8,  bold: true },
  { nombre: "direccion",      x: 126, y: 745, size: 6,  bold: true },
  { nombre: "direccion",      x: 412, y: 746, size: 6,  bold: true },
  { nombre: "numeroMedidor",  x: 198, y: 733, size: 7,  bold: true },
  { nombre: "numeroMedidor",  x: 483, y: 734, size: 7,  bold: true },

  // Lecturas
  { nombre: "lecturaAnterior",x: 130, y: 717, size: 10, bold: true },
  { nombre: "lecturaAnterior",x: 416, y: 718, size: 10, bold: true },
  { nombre: "lecturaActual",  x: 240, y: 717, size: 10, bold: true },
  { nombre: "lecturaActual",  x: 525, y: 718, size: 10, bold: true },
  { nombre: "consumoM3",      x: 194, y: 695, size: 12, bold: true },
  { nombre: "consumoM3",      x: 474, y: 696, size: 12, bold: true },

  // Conceptos y montos
  { nombre: "consumoActual",  x: 133, y: 668, size: 11, bold: false },
  { nombre: "consumoActual",  x: 420, y: 669, size: 11, bold: false },
  { nombre: "adeudoAnterior", x: 133, y: 654, size: 11, bold: false },
  { nombre: "adeudoAnterior", x: 420, y: 655, size: 11, bold: false },
  { nombre: "recargos",       x: 133, y: 640, size: 11, bold: false },
  { nombre: "recargos",       x: 420, y: 641, size: 11, bold: false },
  { nombre: "extras",         x: 133, y: 629, size: 7,  bold: false, maxWidth: 140 },
  { nombre: "extras",         x: 420, y: 630, size: 7,  bold: false, maxWidth: 140 },
  { nombre: "faltaAsamblea",  x: 133, y: 618, size: 9,  bold: false },
  { nombre: "faltaAsamblea",  x: 420, y: 620, size: 9,  bold: false },
  { nombre: "drenaje",        x: 133, y: 605, size: 10, bold: false },
  { nombre: "drenaje",        x: 420, y: 607, size: 10, bold: false },

  { nombre: "totalAPagar",    x: 200, y: 584, size: 14, bold: true, color: "#008000" },
  { nombre: "totalAPagar",    x: 485, y: 586, size: 14, bold: true, color: "#008000" },

  // Nota
  { nombre: "nota",           x: 127, y: 569, size: 8,  bold: false, maxWidth: 152 },
  { nombre: "nota",           x: 412, y: 571, size: 8,  bold: false, maxWidth: 152 },

  // Periodo y fechas
  { nombre: "periodoInicio",  x: 128, y: 534, size: 8,  bold: false },
  { nombre: "periodoInicio",  x: 413, y: 536, size: 8,  bold: false },
  { nombre: "periodoFin",     x: 240, y: 534, size: 8,  bold: false },
  { nombre: "periodoFin",     x: 525, y: 536, size: 8,  bold: false },

  { nombre: "fechaPago1",     x: 128, y: 522, size: 9,  bold: true },
  { nombre: "fechaPago1",     x: 413, y: 524, size: 9,  bold: true },
  { nombre: "horarios1",      x: 128, y: 511, size: 8,  bold: false },
  { nombre: "horarios1",      x: 413, y: 513, size: 8,  bold: false },

  { nombre: "fechaPago2",     x: 128, y: 498, size: 9,  bold: true },
  { nombre: "fechaPago2",     x: 413, y: 500, size: 9,  bold: true },
  { nombre: "horarios2",      x: 128, y: 487, size: 8,  bold: false },
  { nombre: "horarios2",      x: 413, y: 489, size: 8,  bold: false },
];

/**
 * Genera e imprime recibos PDF usando datos de producción y plantilla
 */
export async function generarRecibosPDF(
  recibos: DatosPDFRecibo[],
  config: ConfigPagoPDF
): Promise<void> {
  try {
    const plantillaUrl = "/RECIBO.pdf";
    const plantillaBytes = await fetch(plantillaUrl).then((res) => {
      if (!res.ok) throw new Error("No se pudo cargar el PDF plantilla");
      return res.arrayBuffer();
    });

    const pdfDocFinal = await PDFDocument.create();
    const fontNormal = await pdfDocFinal.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDocFinal.embedFont(StandardFonts.HelveticaBold);

    for (const recibo of recibos) {
      const plantillaPDF = await PDFDocument.load(plantillaBytes);
      const [plantillaPage] = await pdfDocFinal.copyPages(plantillaPDF, [0]);

      // Formateo de datos monetarios
      const format = (val: number) => val > 0 ? `$${val.toFixed(2)}` : "-";

      const datosRecibo: Record<string, string> = {
        mesFacturacion: recibo.mesFacturacion,
        numeroMedidor:  recibo.numeroMedidor,
        nombre:         recibo.nombre,
        direccion:      recibo.direccion,
        lecturaAnterior:recibo.lecturaAnterior.toString(),
        lecturaActual:  recibo.lecturaActual.toString(),
        consumoM3:      `${recibo.consumo} M³`,
        consumoActual:  `$${recibo.consumoActual.toFixed(2)}`,
        adeudoAnterior: format(recibo.adeudoAnterior),
        recargos:       format(recibo.recargos),
        extras:         recibo.cooperaciones.length > 0
                          ? recibo.cooperaciones
                              .map((c) => `${c.nombre}: $${c.monto.toFixed(2)}`)
                              .join("\n")
                          : (recibo.extras > 0 ? format(recibo.extras) : ""),
        faltaAsamblea:  format(recibo.faltaAsamblea),
        drenaje:        `$${recibo.drenaje.toFixed(2)}`,
        totalAPagar:    `$${recibo.total.toFixed(2)}`,
        nota:           recibo.nota,
        periodoInicio:  config.periodoInicio,
        periodoFin:     config.periodoFin,
        fechaPago1:     config.fechaPago1,
        horarios1:      config.horarios1,
        fechaPago2:     config.fechaPago2,
        horarios2:      config.horarios2,
      };

      // Generación de QR (Ajustado para no encimar con el texto de abajo)
      const qrDataUrl = await QRCode.toDataURL(recibo.recibo_id, {
        margin: 1,
        width: 100,
        errorCorrectionLevel: "M",
      });
      const qrImage = await pdfDocFinal.embedPng(qrDataUrl);
      const qrSize = 90;
      
      // El QR se coloca en el espacio blanco inferior
      plantillaPage.drawImage(qrImage, { x: 30,  y: 380, width: qrSize, height: qrSize });
      plantillaPage.drawImage(qrImage, { x: 317, y: 380, width: qrSize, height: qrSize });

      // Dibujar textos siguiendo tu configuración demo
      configuracionCampos.forEach((campo) => {
        const texto = datosRecibo[campo.nombre] || "";
        if (texto) {
          const font = campo.bold ? fontBold : fontNormal;
          let color = rgb(0, 0, 0);

          if (campo.color) {
            const hex = campo.color.replace("#", "");
            color = rgb(
              parseInt(hex.substring(0, 2), 16) / 255,
              parseInt(hex.substring(2, 4), 16) / 255,
              parseInt(hex.substring(4, 6), 16) / 255
            );
          }

          plantillaPage.drawText(texto, {
            x:          campo.x,
            y:          campo.y,
            size:       campo.size,
            font,
            color,
            maxWidth:   campo.maxWidth,
            lineHeight: (campo.nombre === "nota" || campo.nombre === "extras")
                          ? campo.size * 1.2
                          : undefined,
          });
        }
      });

      pdfDocFinal.addPage(plantillaPage);
    }

    const pdfBytes = await pdfDocFinal.save();
    const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    const ventana = window.open(url, "_blank");
    if (ventana) {
      ventana.onload = () => setTimeout(() => ventana.print(), 500);
    }
    setTimeout(() => URL.revokeObjectURL(url), 10000);

  } catch (error) {
    console.error("Error al generar PDF:", error);
    throw error;
  }
}