/**
 * lib/pdf/generar-ticket-pago.ts
 *
 * Genera un ticket de comprobante de pago en formato ~80mm (ancho térmico)
 * usando pdf-lib (sin plantilla, completamente programático).
 *
 * Funciones exportadas:
 *   generarTicketPagoBytes(datos) → Promise<Uint8Array>  ← server-safe, para API
 *   generarTicketPago(datos)      → Promise<void>        ← cliente, abre e imprime
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { DatosTicketPago } from "@/types/finance";

// ~80 mm en puntos (1mm ≈ 2.8346pt)
const PAGE_W = 227;
const MARGIN = 10;
const LINE_H = 11;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return rgb(
    parseInt(h.substring(0, 2), 16) / 255,
    parseInt(h.substring(2, 4), 16) / 255,
    parseInt(h.substring(4, 6), 16) / 255,
  );
}

// ─── Función interna (server-safe) ───────────────────────────────────────────

async function buildTicketPDF(datos: DatosTicketPago): Promise<PDFDocument> {
  const notasLines = datos.notas ? 2 : 0;
  const fixedLines = 14; // cabecera + socio + divisores + total + footer
  const PAGE_H = MARGIN * 2 + (fixedLines + datos.lineas.length + notasLines) * LINE_H + 30;

  const doc        = await PDFDocument.create();
  const fontNormal = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold   = await doc.embedFont(StandardFonts.HelveticaBold);
  const page       = doc.addPage([PAGE_W, PAGE_H]);

  let y = PAGE_H - MARGIN;

  function drawText(
    str: string,
    opts: { size?: number; bold?: boolean; center?: boolean; x?: number; color?: string } = {}
  ) {
    const { size = 8, bold = false, center = false, x = MARGIN, color } = opts;
    const font  = bold ? fontBold : fontNormal;
    const col   = color ? hexToRgb(color) : rgb(0, 0, 0);
    const textW = font.widthOfTextAtSize(str, size);
    const drawX = center ? (PAGE_W - textW) / 2 : x;
    page.drawText(str, { x: drawX, y, size, font, color: col });
    y -= LINE_H;
  }

  function divider() {
    page.drawLine({
      start: { x: MARGIN,          y: y + 4 },
      end:   { x: PAGE_W - MARGIN, y: y + 4 },
      thickness: 0.5,
      color: rgb(0.7, 0.7, 0.7),
    });
    y -= 7;
  }

  function drawRow(left: string, right: string, size = 7, bold = false) {
    const font   = bold ? fontBold : fontNormal;
    const rightW = font.widthOfTextAtSize(right, size);
    page.drawText(left,  { x: MARGIN, y, size, font, color: rgb(0, 0, 0) });
    page.drawText(right, { x: PAGE_W - MARGIN - rightW, y, size, font, color: rgb(0, 0, 0) });
    y -= LINE_H;
  }

  // ── Cabecera ──────────────────────────────────────────────────────────────

  drawText("POZO DE AGUA CAZADERO", { size: 10, bold: true, center: true });
  y -= 1;
  drawText("TICKET DE PAGO", { size: 9, bold: true, center: true });
  y -= 2;
  divider();

  drawText(`Folio: ${datos.folio}`, { size: 7 });
  drawText(`Fecha emision: ${datos.pagado_en}`, { size: 7 });
  divider();

  // ── Socio ─────────────────────────────────────────────────────────────────

  drawText(`Socio: ${datos.socio_nombre}`, { size: 7, bold: true });
  if (datos.direccion) {
    const maxW = PAGE_W - MARGIN * 2;
    let dir    = datos.direccion;
    while (dir.length > 4 && fontNormal.widthOfTextAtSize(`Dir: ${dir}`, 7) > maxW) {
      dir = dir.slice(0, -1);
    }
    drawText(`Dir: ${dir}`, { size: 7 });
  }
  if (datos.numero_medidor) {
    drawText(`Medidor: ${datos.numero_medidor}   Periodo: ${datos.periodo}`, { size: 7 });
  } else {
    drawText(`Periodo: ${datos.periodo}`, { size: 7 });
  }
  divider();

  // ── Líneas de detalle ─────────────────────────────────────────────────────

  for (const linea of datos.lineas) {
    const monto    = `$${linea.subtotal.toFixed(2)}`;
    const montoW   = fontNormal.widthOfTextAtSize(monto, 7);
    const maxDescW = PAGE_W - MARGIN * 2 - montoW - 4;

    let desc = linea.descripcion;
    while (desc.length > 4 && fontNormal.widthOfTextAtSize(desc, 7) > maxDescW) {
      desc = desc.slice(0, -1);
    }

    page.drawText(desc,  { x: MARGIN, y, size: 7, font: fontNormal, color: rgb(0, 0, 0) });
    page.drawText(monto, { x: PAGE_W - MARGIN - montoW, y, size: 7, font: fontNormal, color: rgb(0, 0, 0) });
    y -= LINE_H;
  }

  divider();

  // ── Total ─────────────────────────────────────────────────────────────────

  drawRow("TOTAL PAGADO:", `$${datos.total.toFixed(2)}`, 10, true);
  y -= 2;

  // ── Método y fecha ────────────────────────────────────────────────────────

  drawText(`Metodo: ${datos.metodo_pago}   Pagado: ${datos.pagado_en}`, { size: 7 });
  if (datos.comprobante_url) {
    drawText("Comprobante adjunto", { size: 7 });
  }

  // ── Notas (si hay) ────────────────────────────────────────────────────────

  if (datos.notas) {
    divider();
    const maxW = PAGE_W - MARGIN * 2;
    let nota   = `Nota: ${datos.notas}`;
    while (nota.length > 8 && fontNormal.widthOfTextAtSize(nota, 7) > maxW) {
      nota = nota.slice(0, -1);
    }
    drawText(nota, { size: 7 });
  }

  divider();

  // ── Footer ────────────────────────────────────────────────────────────────

  drawText("¡Gracias por su pago!", { size: 8, center: true, bold: true });

  return doc;
}

// ─── API / servidor (no usa window) ──────────────────────────────────────────

export async function generarTicketPagoBytes(datos: DatosTicketPago): Promise<Uint8Array> {
  const doc = await buildTicketPDF(datos);
  return doc.save();
}

// ─── Cliente — abre e imprime ─────────────────────────────────────────────────

export async function generarTicketPago(datos: DatosTicketPago): Promise<void> {
  const pdfBytes = await generarTicketPagoBytes(datos);
  const blob     = new Blob([pdfBytes as BlobPart], { type: "application/pdf" });
  const url      = URL.createObjectURL(blob);

  const ventana = window.open(url, "_blank");
  if (ventana) {
    ventana.onload = () => { setTimeout(() => ventana.print(), 500); };
  }

  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
