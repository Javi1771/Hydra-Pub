/**
 * src/utils/generarRecibosPDF.ts
 * Generador de recibos basado en coordenadas de diseño validadas.
 */

import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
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
  { nombre: "extras",         x: 133, y: 629, size: 9,  bold: false },
  { nombre: "extras",         x: 420, y: 630, size: 9,  bold: false },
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

    let processed = 0;
    for (const recibo of recibos) {
      // Cargar plantilla por separado para cada recibo — evita que pdf-lib
      // comparta streams internos entre copias y desplace coordenadas
      const plantillaPDF = await PDFDocument.load(plantillaBytes);
      const [plantillaPage] = await pdfDocFinal.copyPages(plantillaPDF, [0]);
      processed++;
      // Ceder el hilo cada 50 páginas para que el navegador no se congele
      if (processed % 50 === 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }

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
        extras:         (() => {
                          const totalCoop = recibo.cooperaciones.reduce((s, c) => s + c.monto, 0);
                          const total = totalCoop + recibo.extras;
                          return total > 0 ? `$${total.toFixed(2)}` : "-";
                        })(),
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

      // QR en ambas copias del recibo (izquierda y derecha)
      const qrDataUrl = await QRCode.toDataURL(recibo.recibo_id, {
        margin: 1,
        width: 100,
        errorCorrectionLevel: "M",
      });
      const qrImage = await pdfDocFinal.embedPng(qrDataUrl);
      const qrSize = 90;
      const qrY = 380;
      plantillaPage.drawImage(qrImage, { x: 30, y: qrY, width: qrSize, height: qrSize });

      // ── Card de acceso al portal ──────────────────────────────────────────────
      // Se dibuja a la derecha del QR izquierdo cuando el socio aún usa contraseña temporal
      if (recibo.password_temp && recibo.folio_ciudadano) {
        const gap      = 14;                 // separación del borde del QR
        const ax       = 30 + qrSize + gap;  // x inicio del card
        const aw       = 148;                // ancho del card
        const pad      = 7;                  // padding interno horizontal
        const lineGap  = 2.0;               // espacio extra entre líneas
        const cardTopY = qrY + qrSize;       // Y superior (pdf-lib: Y crece hacia arriba)

        const hasUrls = !!(recibo.bunker_url || recibo.pagos_url);

        // Altura: titleBar + sección URLs + separador + caja credenciales + nota + paddings
        const urlBlockH = hasUrls
          ? 10 + (recibo.bunker_url ? 11 : 0) + (recibo.pagos_url ? 11 : 0) + 6
          : 0;
        const cardH    = 16 + urlBlockH + 9 + 34 + 10 + pad;
        const cardBotY = cardTopY - cardH;

        // ── Fondo blanco con borde azul ──────────────────────────────────────
        plantillaPage.drawRectangle({
          x: ax, y: cardBotY, width: aw, height: cardH,
          color: rgb(0.97, 0.99, 1),
          borderColor: rgb(0.08, 0.38, 0.56),
          borderWidth: 0.7,
        });

        // ── Barra de título azul ─────────────────────────────────────────────
        const titleBarH = 14;
        plantillaPage.drawRectangle({
          x: ax, y: cardTopY - titleBarH, width: aw, height: titleBarH,
          color: rgb(0.08, 0.38, 0.56),
        });
        plantillaPage.drawText("¡Accede al Portal Ciudadano!", {
          x: ax + pad, y: cardTopY - titleBarH + 4,
          size: 6.5, font: fontBold, color: rgb(1, 1, 1),
        });

        let cy = cardTopY - titleBarH - pad - 2;

        function row(
          text: string,
          opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number } = {}
        ) {
          const { size = 5.8, bold = false, color = [0.15, 0.15, 0.15], indent = 0 } = opts;
          plantillaPage.drawText(text, {
            x: ax + pad + indent, y: cy,
            size, font: bold ? fontBold : fontNormal,
            color: rgb(color[0], color[1], color[2]),
            maxWidth: aw - pad * 2 - indent,
          });
          cy -= size + lineGap;
        }

        // URLs (si existen)
        if (hasUrls) {
          row("Plataformas digitales:", { bold: true, color: [0.08, 0.38, 0.56] });
          if (recibo.bunker_url) row(`Portal: ${recibo.bunker_url}`, { indent: 4, color: [0.08, 0.38, 0.56] });
          if (recibo.pagos_url)  row(`Pagos:  ${recibo.pagos_url}`,  { indent: 4, color: [0.08, 0.38, 0.56] });
          cy -= 5;
        }

        // Separador punteado
        plantillaPage.drawLine({
          start: { x: ax + pad,      y: cy + 3 },
          end:   { x: ax + aw - pad, y: cy + 3 },
          thickness: 0.5, color: rgb(0.08, 0.38, 0.56),
          dashArray: [3, 2],
        });
        cy -= 6;

        // ── Caja de credenciales ─────────────────────────────────────────────
        const credBoxH = 35;
        plantillaPage.drawRectangle({
          x: ax + pad, y: cy - credBoxH + 6,
          width: aw - pad * 2, height: credBoxH,
          color: rgb(0.92, 0.96, 1),
          borderColor: rgb(0.55, 0.75, 0.92),
          borderWidth: 0.5,
        });

        cy -= 2;
        row("Tu acceso de primer ingreso:", { bold: true, size: 5.5, color: [0.04, 0.25, 0.40], indent: 5 });
        cy -= 2;
        row(`Folio:`, { size: 5.5, color: [0.04, 0.25, 0.40], indent: 9 });
        cy += 5.5 + lineGap; // retroceder para poner el valor en la misma línea
        plantillaPage.drawText(recibo.folio_ciudadano, {
          x: ax + pad + 35, y: cy,
          size: 7, font: fontBold, color: rgb(0.04, 0.25, 0.40),
        });
        cy -= 7 + lineGap + 3;
        row(`Contrasena:`, { size: 5.5, color: [0.35, 0.08, 0.0], indent: 9 });
        cy += 5.5 + lineGap;
        plantillaPage.drawText("12345678", {
          x: ax + pad + 49, y: cy,
          size: 7, font: fontBold, color: rgb(0.55, 0.1, 0.0),
        });
        cy -= 7 + lineGap + 3;

        // Nota al pie
        plantillaPage.drawText("* Contrasena temporal. Se le pedira actualizarla en su primer acceso.", {
          x: ax + pad, y: cy,
          size: 4.5, font: fontNormal,
          color: rgb(0.45, 0.45, 0.45),
          maxWidth: aw - pad * 2,
          lineHeight: 5.5,
        });
      }

      // ── Marca de agua VENCIDO (detrás del contenido) ─────────────────────
      if (recibo.es_atrasado) {
        const wText    = "VENCIDO";
        const wSize    = 78;
        const wOpacity = 0.26;
        const wColor   = rgb(0.82, 0.04, 0.04);
        const wAngle   = degrees(42);
        // Dos copias por página: izquierda y derecha
        const copias = [
          { x: 44,  y: 488 },
          { x: 328, y: 488 },
        ];
        for (const pos of copias) {
          plantillaPage.drawText(wText, {
            x:       pos.x,
            y:       pos.y,
            size:    wSize,
            font:    fontBold,
            color:   wColor,
            opacity: wOpacity,
            rotate:  wAngle,
          });
        }
      }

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

    // Abrir en ventana nueva; el administrador decide si imprime o descarga desde ahí.
    const ventana = window.open(url, "_blank");
    if (ventana) {
      ventana.onload = () => setTimeout(() => ventana.print(), 500);
    }
    setTimeout(() => URL.revokeObjectURL(url), 30000);

  } catch (error) {
    console.error("Error al generar PDF:", error);
    throw error;
  }
}