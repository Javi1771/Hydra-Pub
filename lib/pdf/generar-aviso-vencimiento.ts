/**
 * lib/pdf/generar-aviso-vencimiento.ts
 *
 * Genera un aviso de pago (~80mm) para cooperaciones pendientes, parciales o vencidas.
 * Color diferenciado por estado:
 *   parcial  → azul  (pago parcial registrado, queda saldo)
 *   vencido  → rojo  (fecha límite superada)
 *   pendiente → rojo (sin pagos aún)
 * - Desglose de adeudo (cooperación + multas si aplica)
 * - Instrucción de pago al pie
 */

import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { DatosAvisoVencimiento } from "@/types/finance";

const PAGE_W = 227;
const MARGIN  = 10;
const INNER_W = PAGE_W - MARGIN * 2;
const LINE_H  = 10.5;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function san(str: string): string {
  return (str ?? "")
    .replace(/\u2013|\u2014/g, "-")   // en-dash, em-dash → hyphen
    .replace(/\u2018|\u2019/g, "'")   // smart quotes
    .replace(/\u201C|\u201D/g, '"')   // smart double quotes
    .replace(/\u2022/g, "*")          // bullet
    .replace(/[^\x00-\xFF]/g, "?");
}

function wordWrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = san(text).split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [san(text)];
}

// ─── Builder ─────────────────────────────────────────────────────────────────

async function buildAvisoPDF(datos: DatosAvisoVencimiento): Promise<PDFDocument> {
  const doc   = await PDFDocument.create();
  const fontN = await doc.embedFont(StandardFonts.Helvetica);
  const fontB = await doc.embedFont(StandardFonts.HelveticaBold);

  const conceptoLines = wordWrap(datos.concepto, fontN, 7, INNER_W - 4);
  const nombreLines   = wordWrap(datos.socio_nombre, fontB, 7, INNER_W * 0.55);
  const lineas        = datos.lineas_desglose ?? [];
  const esVencido     = datos.estado === "vencido";
  const esParcial     = datos.estado === "parcial";

  // Paleta de color según estado: parcial → azul, vencido/pendiente → rojo
  const C = esParcial ? {
    banner:      [0.08, 0.35, 0.75] as [number,number,number],
    bannerDark:  [0.05, 0.22, 0.55] as [number,number,number],
    bannerDot:   [0.45, 0.70, 0.95] as [number,number,number],
    bannerText:  [0.80, 0.90, 1.00] as [number,number,number],
    accent:      [0.08, 0.35, 0.75] as [number,number,number],
    accentLight: [0.93, 0.96, 1.00] as [number,number,number],
    accentBorder:[0.20, 0.50, 0.88] as [number,number,number],
    label:       [0.08, 0.30, 0.70] as [number,number,number],
    amount:      [0.06, 0.28, 0.68] as [number,number,number],
    stripe:      [0.10, 0.40, 0.80] as [number,number,number],
  } : {
    banner:      [0.75, 0.08, 0.08] as [number,number,number],
    bannerDark:  [0.55, 0.04, 0.04] as [number,number,number],
    bannerDot:   [0.90, 0.55, 0.55] as [number,number,number],
    bannerText:  [1.00, 0.80, 0.80] as [number,number,number],
    accent:      [0.75, 0.08, 0.08] as [number,number,number],
    accentLight: [0.99, 0.94, 0.94] as [number,number,number],
    accentBorder:[0.80, 0.20, 0.20] as [number,number,number],
    label:       [0.65, 0.05, 0.05] as [number,number,number],
    amount:      [0.72, 0.05, 0.05] as [number,number,number],
    stripe:      [0.75, 0.08, 0.08] as [number,number,number],
  };

  // Altura estimada
  const desgloseLineCount = lineas.reduce((acc, l) => {
    const monto    = `$${l.subtotal.toFixed(2)}`;
    const montoW   = 30; // approximate
    const maxDescW = INNER_W - montoW - 8;
    return acc + wordWrap(l.descripcion, fontN, 6.5, maxDescW).length;
  }, 0);

  const fixedCount =
    5 +                           // banner rojo
    5 +                           // encabezado + padding
    (nombreLines.length + 3) +    // socio + contrato + fecha + vencimiento
    (1 + conceptoLines.length) +  // concepto
    (lineas.length > 0 ? 2 + desgloseLineCount : 0) + // desglose
    4 +                           // total destacado
    3;                            // footer

  const PAGE_H = MARGIN * 2 + fixedCount * LINE_H + 30;
  const page   = doc.addPage([PAGE_W, PAGE_H]);
  let   y      = PAGE_H - MARGIN;

  // ── Draw helpers ──────────────────────────────────────────────────────────

  function text(
    str: string,
    opts: {
      size?:   number;
      bold?:   boolean;
      center?: boolean;
      right?:  boolean;
      x?:      number;
      color?:  [number, number, number];
    } = {}
  ) {
    const { size = 7, bold = false, center = false, right = false, x = MARGIN } = opts;
    const font  = bold ? fontB : fontN;
    const col   = opts.color ? rgb(opts.color[0], opts.color[1], opts.color[2]) : rgb(0, 0, 0);
    let   drawX = x;
    if (center) drawX = (PAGE_W - font.widthOfTextAtSize(str, size)) / 2;
    if (right)  drawX = PAGE_W - MARGIN - font.widthOfTextAtSize(str, size);
    page.drawText(str, { x: drawX, y, size, font, color: col });
  }

  function nl(n = 1)    { y -= LINE_H * n; }
  function nlPx(px: number) { y -= px; }

  function hline(col: [number, number, number] = [0.8, 0.8, 0.8], thickness = 0.5) {
    page.drawLine({
      start: { x: MARGIN, y: y + 3 },
      end:   { x: PAGE_W - MARGIN, y: y + 3 },
      thickness,
      color: rgb(col[0], col[1], col[2]),
    });
  }

  function rect(rx: number, ry: number, rw: number, rh: number, fill: [number, number, number]) {
    page.drawRectangle({
      x: rx, y: ry, width: rw, height: rh,
      color: rgb(fill[0], fill[1], fill[2]),
    });
  }

  function textWrapped(
    lines: string[],
    opts: { size?: number; bold?: boolean; x?: number; color?: [number, number, number]; center?: boolean } = {}
  ) {
    const { size = 7 } = opts;
    const tight = size + 2.5;
    lines.forEach((ln, i) => {
      text(san(ln), opts);
      if (i < lines.length - 1) y -= tight;
    });
  }

  // ── Banner superior ───────────────────────────────────────────────────────

  const banH = LINE_H * 5 + 6;
  rect(0, PAGE_H - banH, PAGE_W, banH, C.banner);
  rect(0, PAGE_H - banH, PAGE_W, 3, C.bannerDark);

  nlPx(4);
  text("AVISO DE PAGO", {
    size: 11, bold: true, center: true, color: [1, 1, 1],
  });
  nl(1.1);
  text(
    esVencido  ? "Cooperacion VENCIDA — Pago urgente requerido" :
    esParcial  ? "Cooperacion con pago parcial — Saldo pendiente" :
                 "Cooperacion pendiente de pago",
    { size: 6.5, center: true, color: C.bannerText }
  );
  nl(1.0);

  // Separador punteado
  const sepY = y + 3;
  for (let ix = MARGIN; ix < PAGE_W - MARGIN; ix += 5) {
    page.drawLine({
      start: { x: ix, y: sepY }, end: { x: ix + 2.5, y: sepY },
      thickness: 0.7, color: rgb(C.bannerDot[0], C.bannerDot[1], C.bannerDot[2]),
    });
  }
  nl(1.0);

  text("Favor de pasar a regularizar su situacion.", {
    size: 6.5, center: true, color: C.bannerText,
  });
  nl(1.2);

  // ── Encabezado ────────────────────────────────────────────────────────────

  nlPx(16);
  text("POZO DE AGUA CAZADERO", { size: 9.5, bold: true, center: true });
  nl(0.9);
  text(`Emitido: ${san(datos.fecha_aviso)}`, { size: 6.5, center: true, color: [0.55, 0.55, 0.55] });
  nl(0.8);
  hline([0.8, 0.8, 0.8]);
  nl(0.9);

  // ── Datos del socio ───────────────────────────────────────────────────────

  text("Socio:", { size: 7, bold: true });
  if (nombreLines.length === 1) {
    text(san(nombreLines[0]), { size: 7, bold: true, right: true });
    nl(0.95);
  } else {
    nl(0.85);
    textWrapped(nombreLines, { size: 7, bold: true, x: MARGIN + 4 });
    nl(0.9);
  }

  text("Contrato:", { size: 7, bold: true });
  text(san(datos.numero_contrato), { size: 7, right: true });
  nl(0.95);

  text("Fecha aviso:", { size: 7, bold: true });
  text(san(datos.fecha_aviso), { size: 7, right: true });
  nl(0.95);

  if (datos.fecha_vencimiento) {
    text("Fecha limite:", { size: 7, bold: true, color: C.accent });
    text(san(datos.fecha_vencimiento), { size: 7, right: true, color: C.accent });
    nl(0.8);
  }

  hline([0.85, 0.85, 0.85]);
  nl(0.9);

  // ── Concepto ─────────────────────────────────────────────────────────────

  text("Concepto:", { size: 7, bold: true, color: [0.35, 0.35, 0.35] });
  nl(0.85);
  textWrapped(conceptoLines, { size: 7, x: MARGIN + 4 });
  nl(0.85);
  hline([0.85, 0.85, 0.85]);
  nl(0.9);

  // ── Desglose (si hay) ─────────────────────────────────────────────────────

  if (lineas.length > 0) {
    text("Desglose del adeudo:", { size: 6.5, bold: true, color: [0.35, 0.35, 0.35] });
    nl(0.9);
    for (const linea of lineas) {
      const esMulta  = linea.tipo === "multa";
      const monto    = `$${linea.subtotal.toFixed(2)}`;
      const montoW   = fontN.widthOfTextAtSize(monto, 6.5);
      const maxDescW = INNER_W - montoW - 8;
      const descLines = wordWrap(linea.descripcion, fontN, 6.5, maxDescW);
      const colText: [number, number, number] = esMulta ? [0.70, 0.10, 0.10] : [0.20, 0.20, 0.20];

      // First line: description + amount on same line
      text(san(descLines[0]), { size: 6.5, color: colText });
      text(monto, { size: 6.5, right: true, bold: true, color: colText });
      nl(0.85);
      // Continuation lines (if description wraps)
      for (let li = 1; li < descLines.length; li++) {
        text(san(descLines[li]), { size: 6.5, x: MARGIN + 6, color: colText });
        nl(0.82);
      }
    }
    hline([0.8, 0.8, 0.8]);
    nl(0.9);
  }

  // ── Caja de total ─────────────────────────────────────────────────────────

  const cajaH = LINE_H * 2 + 4;
  const cajaY = y - cajaH + LINE_H * 0.9;
  page.drawRectangle({
    x: MARGIN - 2, y: cajaY - 2, width: INNER_W + 4, height: cajaH + 4,
    color: rgb(C.accentLight[0], C.accentLight[1], C.accentLight[2]),
    borderColor: rgb(C.accentBorder[0], C.accentBorder[1], C.accentBorder[2]),
    borderWidth: 0.8,
  });

  text("SALDO A PAGAR:", {
    size: 7.5, bold: true, color: C.label,
  });
  text(`$${datos.saldo_pendiente.toFixed(2)}`, {
    size: 13, bold: true, right: true, color: C.amount,
  });
  nl(1.3);

  text("Cooperacion total:", { size: 6.5, color: [0.40, 0.40, 0.40] });
  text(`$${datos.monto_total.toFixed(2)}`, { size: 6.5, right: true, color: [0.40, 0.40, 0.40] });
  nl(0.8);
  hline([0.75, 0.75, 0.75]);

  // ── Footer ────────────────────────────────────────────────────────────────

  nlPx(6);
  text("Acercarse a oficinas para regularizar", { size: 6.5, center: true, color: [0.45, 0.45, 0.45] });
  nl(0.85);
  text("su situacion a la brevedad posible.", { size: 6.5, center: true, color: [0.45, 0.45, 0.45] });
  nl(0.9);
  text(
    new Date().toLocaleDateString("es-MX", { year: "numeric", month: "long", day: "numeric" }),
    { size: 6, center: true, color: [0.65, 0.65, 0.65] }
  );

  // Franja inferior decorativa
  rect(0, 0, PAGE_W, 4, C.stripe);

  return doc;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

export async function generarAvisoVencimientoBytes(
  datos: DatosAvisoVencimiento
): Promise<Uint8Array> {
  const doc = await buildAvisoPDF(datos);
  return doc.save();
}

export async function generarAvisoVencimiento(
  datos: DatosAvisoVencimiento
): Promise<void> {
  const bytes = await generarAvisoVencimientoBytes(datos);
  const blob  = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url   = URL.createObjectURL(blob);

  const ventana = window.open(url, "_blank");
  if (ventana) {
    ventana.onload = () => setTimeout(() => ventana.print(), 500);
  }
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
