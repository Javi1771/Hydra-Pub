/**
 * lib/pdf/generar-ticket-cooperacion.ts
 *
 * Ticket de comprobante para cooperaciones mayores.
 * - Word-wrap automático para conceptos y nombres largos.
 * - Diseño diferenciado: pago parcial (azul) vs. completo (verde celebración).
 */

import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { DatosTicketCooperacion } from "@/types/finance";

// ~80 mm en puntos
const PAGE_W = 227;
const MARGIN  = 10;
const INNER_W = PAGE_W - MARGIN * 2;
const LINE_H  = 10.5;  // espaciado base entre líneas

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Reemplaza caracteres fuera de WinAnsi/Latin-1 que pdf-lib no puede codificar. */
function san(str: string): string {
  return (str ?? "").replace(/[^\x00-\xFF]/g, "?");
}

/** Calcula el % de progreso, máximo 100. */
function progPct(pagado: number, total: number): number {
  if (total <= 0) return 100;
  return Math.min(100, Math.round((pagado / total) * 100));
}

/**
 * Divide un texto en líneas que caben dentro de `maxWidth` puntos.
 * Respeta palabras completas (no parte palabras).
 */
function wordWrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words  = san(text).split(" ");
  const lines: string[] = [];
  let   cur    = "";

  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      // Si la palabra sola es más ancha que maxWidth, la dejamos igual (no parte)
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [san(text)];
}

// ─── Builder ─────────────────────────────────────────────────────────────────

async function buildTicketCooperacion(
  datos: DatosTicketCooperacion
): Promise<PDFDocument> {
  const doc        = await PDFDocument.create();
  const fontN      = await doc.embedFont(StandardFonts.Helvetica);
  const fontB      = await doc.embedFont(StandardFonts.HelveticaBold);

  const esCompleto = datos.es_pago_completo;

  // ── Pre-calcular líneas para determinar altura de página ──────────────────
  const conceptoLines = wordWrap(datos.concepto, fontN, 7, INNER_W - 4);
  const nombreLines   = wordWrap(datos.socio_nombre, fontB, 7, INNER_W * 0.55);

  const bannerLines   = esCompleto ? 4 : 0;
  const histItems     = datos.historial?.length ?? 0;
  const hasNotas      = !!datos.notas;

  // Líneas fijas: header(3) + socio(1+extra) + contrato(1) + fecha(1) + sep + concepto(1+extra)
  //   + sep + pago(2) + metodo(1) + sep + totales(2-3) + barra(2) + sep + hist + notas + footer(3)
  const fixedCount =
    bannerLines +
    3 +                                    // header: titulo + tipo + folio
    (nombreLines.length) +                 // socio (puede ser >1 línea)
    3 +                                    // contrato + fecha + sep
    (1 + conceptoLines.length) +           // label "Concepto:" + líneas del concepto
    3 +                                    // sep + "ESTE PAGO" + monto+metodo
    1 +                                    // sep
    (esCompleto ? 3 : 4) +                // totales + barra (sin saldo si completo)
    1 +                                    // sep
    (histItems > 0 ? 2 + histItems : 0) + // historial
    (hasNotas ? 2 : 0) +                  // notas
    4;                                     // footer

  const PAGE_H = MARGIN * 2 + fixedCount * LINE_H + 20;

  const page = doc.addPage([PAGE_W, PAGE_H]);
  let   y    = PAGE_H - MARGIN;

  // ── Funciones de dibujo ───────────────────────────────────────────────────

  function text(
    str: string,
    opts: {
      size?:   number;
      bold?:   boolean;
      center?: boolean;
      right?:  boolean;
      x?:      number;
      y?:      number;
      color?:  [number, number, number];
    } = {}
  ) {
    const { size = 7, bold = false, center = false, right = false, x = MARGIN } = opts;
    const font  = bold ? fontB : fontN;
    const col   = opts.color ? rgb(opts.color[0], opts.color[1], opts.color[2]) : rgb(0, 0, 0);
    const drawY = opts.y ?? y;
    let   drawX = x;
    if (center) drawX = (PAGE_W - font.widthOfTextAtSize(str, size)) / 2;
    if (right)  drawX = PAGE_W - MARGIN - font.widthOfTextAtSize(str, size);
    page.drawText(str, { x: drawX, y: drawY, size, font, color: col });
  }

  function nl(n = 1)  { y -= LINE_H * n; }
  function nlPx(px: number) { y -= px; }

  function hline(
    col: [number, number, number] = [0.8, 0.8, 0.8],
    thickness = 0.5,
    dashed    = false
  ) {
    page.drawLine({
      start: { x: MARGIN, y: y + 3 },
      end:   { x: PAGE_W - MARGIN, y: y + 3 },
      thickness,
      color: rgb(col[0], col[1], col[2]),
      ...(dashed ? { dashArray: [3, 2] } : {}),
    });
  }

  function rect(
    rx: number, ry: number, rw: number, rh: number,
    fill: [number, number, number],
    border?: [number, number, number],
    bw = 0.7
  ) {
    page.drawRectangle({
      x: rx, y: ry, width: rw, height: rh,
      color: rgb(fill[0], fill[1], fill[2]),
      ...(border ? { borderColor: rgb(border[0], border[1], border[2]), borderWidth: bw } : {}),
    });
  }

  /**
   * Dibuja texto con word-wrap y avanza `y` exactamente lo necesario.
   * Devuelve cuántas líneas ocupó.
   */
  function textWrapped(
    lines: string[],
    opts: { size?: number; bold?: boolean; center?: boolean; x?: number; color?: [number, number, number] } = {}
  ) {
    const { size = 7 } = opts;
    const tight = size + 2.5; // interlineado apretado dentro del bloque
    lines.forEach((ln, i) => {
      text(san(ln), opts);
      if (i < lines.length - 1) y -= tight;
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BANNER SUPERIOR
  // ═══════════════════════════════════════════════════════════════════════════

  if (esCompleto) {
    // Fondo verde degradado simulado con dos rectángulos
    const banH = LINE_H * bannerLines + 6;
    rect(0, PAGE_H - banH, PAGE_W, banH, [0.07, 0.55, 0.25]);
    rect(0, PAGE_H - banH, PAGE_W, 3,    [0.04, 0.40, 0.18]);  // franja oscura arriba

    // Texto grande
    text("COOPERACION LIQUIDADA", {
      size: 10, bold: true, center: true,
      color: [1, 1, 1],
    });
    nl(1.1);
    text("Saldo pagado en su totalidad", {
      size: 7.5, center: true, color: [0.78, 1, 0.82],
    });
    nl(1.1);

    // Separador decorativo punteado
    const sepY = y + 3;
    for (let ix = MARGIN; ix < PAGE_W - MARGIN; ix += 5) {
      page.drawLine({
        start: { x: ix, y: sepY }, end: { x: ix + 2.5, y: sepY },
        thickness: 0.7, color: rgb(0.4, 0.85, 0.5),
      });
    }
    nl(1);

    text("Muchas gracias por su pago puntual.", {
      size: 6.5, center: true, color: [0.78, 1, 0.82],
    });
    nl(1.2);

  } else {
    // Pago parcial: franja azul delgada
    rect(0, PAGE_H - 5, PAGE_W, 5, [0.10, 0.40, 0.75]);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ENCABEZADO
  // ═══════════════════════════════════════════════════════════════════════════

  nlPx(4);
  text("COMPROBANTE DE PAGO", { size: 9.5, bold: true, center: true });
  nl(0.9);
  text(esCompleto ? "Cooperacion — Pago Final" : "Cooperacion — Pago Parcial", {
    size: 7, center: true,
    color: esCompleto ? [0.07, 0.55, 0.25] : [0.15, 0.35, 0.70],
  });
  nl(0.9);
  text(san(datos.folio), { size: 6.5, center: true, color: [0.55, 0.55, 0.55] });
  nl(0.8);
  hline();
  nl(0.9);

  // ═══════════════════════════════════════════════════════════════════════════
  // DATOS DEL SOCIO
  // ═══════════════════════════════════════════════════════════════════════════

  // Socio — con word-wrap si el nombre es largo
  text("Socio:", { size: 7, bold: true });
  if (nombreLines.length === 1) {
    text(san(nombreLines[0]), { size: 7, bold: true, right: true });
    nl(0.95);
  } else {
    // Nombre en líneas propias debajo de la etiqueta
    nl(0.85);
    textWrapped(nombreLines, { size: 7, bold: true, x: MARGIN + 4 });
    nl(0.9);
  }

  text("Contrato:", { size: 7, bold: true });
  text(san(datos.numero_contrato), { size: 7, right: true });
  nl(0.95);

  text("Fecha:", { size: 7, bold: true });
  text(san(datos.fecha_pago), { size: 7, right: true });
  nl(0.8);
  hline([0.85, 0.85, 0.85]);
  nl(0.9);

  // ═══════════════════════════════════════════════════════════════════════════
  // CONCEPTO
  // ═══════════════════════════════════════════════════════════════════════════

  text("Concepto:", { size: 7, bold: true, color: [0.35, 0.35, 0.35] });
  nl(0.85);
  textWrapped(conceptoLines, { size: 7, x: MARGIN + 4 });
  nl(0.85);
  hline([0.85, 0.85, 0.85]);
  nl(0.9);

  // ═══════════════════════════════════════════════════════════════════════════
  // ESTE PAGO
  // ═══════════════════════════════════════════════════════════════════════════

  // Caja de monto destacado
  const cajaH = LINE_H * 2 + 4;
  const cajaY = y - cajaH + LINE_H * 0.9;
  rect(
    MARGIN - 2, cajaY - 2, INNER_W + 4, cajaH + 4,
    esCompleto ? [0.93, 1, 0.94] : [0.94, 0.97, 1],
    esCompleto ? [0.20, 0.72, 0.35] : [0.25, 0.55, 0.90],
    0.8
  );

  text("ESTE PAGO:", {
    size: 7, bold: true,
    color: esCompleto ? [0.05, 0.40, 0.18] : [0.10, 0.30, 0.65],
  });
  const montoStr = `$${datos.monto_este_pago.toFixed(2)}`;
  text(montoStr, {
    size: 13, bold: true, right: true,
    color: esCompleto ? [0.04, 0.48, 0.20] : [0.08, 0.35, 0.75],
  });
  nl(1.3);

  const metodoLabel =
    datos.metodo_pago === "efectivo"      ? "Efectivo" :
    datos.metodo_pago === "transferencia" ? "Transferencia" :
    datos.metodo_pago === "tarjeta"       ? "Tarjeta" : san(datos.metodo_pago);

  text("Metodo:", { size: 6.5, bold: true, color: [0.45, 0.45, 0.45] });
  text(metodoLabel, { size: 6.5, right: true, color: [0.35, 0.35, 0.35] });
  nl(0.85);
  hline();
  nl(0.9);

  // ═══════════════════════════════════════════════════════════════════════════
  // RESUMEN + BARRA DE PROGRESO
  // ═══════════════════════════════════════════════════════════════════════════

  text("Total cooperacion:", { size: 7, bold: true });
  text(`$${datos.monto_total.toFixed(2)}`, { size: 7, right: true });
  nl(0.95);

  text("Pagado acumulado:", { size: 7, bold: true });
  text(`$${datos.monto_pagado_acumulado.toFixed(2)}`, {
    size: 7, bold: true, right: true,
    color: [0.05, 0.50, 0.18],
  });
  nl(0.95);

  if (!esCompleto) {
    text("Saldo pendiente:", { size: 7, bold: true });
    text(`$${datos.saldo_pendiente.toFixed(2)}`, {
      size: 7, bold: true, right: true,
      color: [0.78, 0.30, 0.0],
    });
    nl(0.95);
  }

  // Barra de progreso
  nlPx(3);
  const barW  = INNER_W;
  const barH  = 7;
  const pct_  = progPct(datos.monto_pagado_acumulado, datos.monto_total);
  const fillW = Math.max(3, Math.round(barW * pct_ / 100));

  rect(MARGIN, y - barH + 2, barW, barH, [0.88, 0.88, 0.88]);
  rect(
    MARGIN, y - barH + 2, fillW, barH,
    esCompleto ? [0.10, 0.62, 0.28] : [0.18, 0.50, 0.85]
  );
  const pctStr = `${pct_}%`;
  const pctTW  = fontB.widthOfTextAtSize(pctStr, 5);
  const pctTX  = Math.max(MARGIN + 2, MARGIN + fillW / 2 - pctTW / 2);
  page.drawText(pctStr, {
    x: pctTX, y: y - barH + 3.5,
    size: 5, font: fontB, color: rgb(1, 1, 1),
  });
  nlPx(barH + 2);

  // ═══════════════════════════════════════════════════════════════════════════
  // HISTORIAL DE PAGOS
  // ═══════════════════════════════════════════════════════════════════════════

  if (histItems > 0) {
    nlPx(3);
    hline([0.82, 0.82, 0.82], 0.5, true);
    nl(0.9);
    text("Historial:", { size: 6.5, bold: true, color: [0.35, 0.35, 0.35] });
    nl(0.85);
    (datos.historial ?? []).forEach((h, i) => {
      text(`  ${i + 1}. ${h.fecha}`, { size: 6, color: [0.40, 0.40, 0.40] });
      text(`$${h.monto.toFixed(2)}`, { size: 6, right: true, color: [0.20, 0.52, 0.20] });
      nl(0.85);
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // NOTAS
  // ═══════════════════════════════════════════════════════════════════════════

  if (hasNotas) {
    hline([0.85, 0.85, 0.85]);
    nl(0.85);
    const notaLines = wordWrap(`Nota: ${datos.notas!}`, fontN, 6.5, INNER_W);
    textWrapped(notaLines, { size: 6.5, color: [0.45, 0.45, 0.45] });
    nl(0.85);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FOOTER
  // ═══════════════════════════════════════════════════════════════════════════

  nlPx(4);
  hline([0.75, 0.75, 0.75]);
  nl(0.9);
  text("Conserve este comprobante", { size: 6.5, center: true, color: [0.50, 0.50, 0.50] });
  nl(0.85);
  text(
    new Date().toLocaleDateString("es-MX", { year: "numeric", month: "long", day: "numeric" }),
    { size: 6, center: true, color: [0.65, 0.65, 0.65] }
  );

  // Franja inferior decorativa
  if (esCompleto) {
    rect(0, 0, PAGE_W, 4, [0.07, 0.55, 0.25]);
  } else {
    rect(0, 0, PAGE_W, 3, [0.18, 0.50, 0.85]);
  }

  return doc;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

export async function generarTicketCooperacionBytes(
  datos: DatosTicketCooperacion
): Promise<Uint8Array> {
  const doc = await buildTicketCooperacion(datos);
  return doc.save();
}

export async function generarTicketCooperacion(
  datos: DatosTicketCooperacion
): Promise<void> {
  const bytes = await generarTicketCooperacionBytes(datos);
  const blob  = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url   = URL.createObjectURL(blob);

  const ventana = window.open(url, "_blank");
  if (ventana) {
    ventana.onload = () => setTimeout(() => ventana.print(), 500);
  }
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
