/**
 * WebUSB driver – DigitalPersona U.are.U 4500 Fingerprint Reader
 *
 * PREREQUISITO (una sola vez por máquina, Windows):
 *   1. Descarga Zadig → https://zadig.akeo.ie/
 *   2. Conecta el lector al USB
 *   3. Zadig → Options → "List All Devices"
 *   4. Selecciona "U.are.U 4500" → elige WinUSB → clic "Install Driver"
 *   WinUSB ya está incluido en Windows; Zadig sólo lo asigna al dispositivo.
 *
 * Navegadores compatibles: Chrome y Edge (WebUSB API).
 * NO funciona en Firefox ni Safari.
 *
 * Protocolo basado en el driver uru4000 de libfprint (open-source).
 */

/* ── Tipos WebUSB (no incluidos en lib dom por defecto) ─────────────────── */
declare global {
  interface Navigator { usb: USB; }
  interface USB {
    getDevices(): Promise<USBDevice[]>;
    requestDevice(options: USBDeviceRequestOptions): Promise<USBDevice>;
  }
  interface USBDeviceRequestOptions { filters: USBDeviceFilter[]; }
  interface USBDeviceFilter { vendorId?: number; productId?: number; }
  interface USBConfiguration {
    configurationValue: number;
    interfaces: USBInterface[];
  }
  interface USBInterface {
    interfaceNumber: number;
    claimed: boolean;
  }
  interface USBDevice {
    vendorId: number; productId: number; opened: boolean;
    configuration: USBConfiguration | null;
    open(): Promise<void>; close(): Promise<void>;
    forget(): Promise<void>;
    selectConfiguration(n: number): Promise<void>;
    claimInterface(n: number): Promise<void>;
    releaseInterface(n: number): Promise<void>;
    controlTransferOut(setup: USBControlTransferParameters, data?: BufferSource): Promise<USBOutTransferResult>;
    controlTransferIn(setup: USBControlTransferParameters, length: number): Promise<USBInTransferResult>;
    transferIn(ep: number, length: number): Promise<USBInTransferResult>;
  }
  interface USBControlTransferParameters {
    requestType: "standard"|"class"|"vendor"; recipient: "device"|"interface"|"endpoint"|"other";
    request: number; value: number; index: number;
  }
  interface USBInTransferResult  { data: DataView; status: "ok"|"stall"|"babble"; }
  interface USBOutTransferResult { bytesWritten: number; status: "ok"|"stall"; }
}

/* ── Identificadores USB ────────────────────────────────────────────────── */
const VENDOR_ID  = 0x05ba;
const PRODUCT_ID = 0x000a; // U.are.U 4500

/* ── Endpoints (número sin bit de dirección) ────────────────────────────── */
const EP_DATA_IN = 1; // 0x81 bulk — datos de imagen

/* ── Registros internos (protocolo uru4000) ─────────────────────────────── */
const REG_MODE   = 0x4e;
const REG_STATUS = 0x93;

/* ── Valores de modo ────────────────────────────────────────────────────── */
const MODE_IDLE     = 0x00;
const MODE_AWAIT_ON = 0x10; // esperar dedo sobre el sensor
const MODE_CAPTURE  = 0x20; // disparar captura

/* ── Dimensiones de imagen (U.are.U 4500 · 500 DPI) ────────────────────── */
export const IMG_WIDTH  = 356;
export const IMG_HEIGHT = 292;

/* ── I/O de registros via control transfers ─────────────────────────────── */

async function writeReg(dev: USBDevice, reg: number, val: number): Promise<void> {
  const res = await dev.controlTransferOut(
    { requestType: "vendor", recipient: "device", request: 0x0c, value: reg, index: 0 },
    new Uint8Array([val]) as BufferSource,
  );
  if (res.status !== "ok")
    throw new Error(`Error escribiendo reg 0x${reg.toString(16)}: ${res.status}`);
}

async function readReg(dev: USBDevice, reg: number, len = 1): Promise<Uint8Array> {
  const res = await dev.controlTransferIn(
    { requestType: "vendor", recipient: "device", request: 0x0c, value: reg, index: 0 },
    len,
  );
  if (res.status !== "ok" || !res.data)
    throw new Error(`Error leyendo reg 0x${reg.toString(16)}`);
  return new Uint8Array(res.data.buffer);
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/* ── API pública ─────────────────────────────────────────────────────────── */

/**
 * Abre el selector de dispositivo WebUSB y reclama la primera interfaz disponible.
 * El usuario debe seleccionar el lector en el diálogo del navegador.
 */
export async function abrirLector(): Promise<USBDevice> {
  if (!navigator.usb) {
    throw new Error(
      "Tu navegador no soporta WebUSB. Usa Google Chrome o Microsoft Edge.",
    );
  }

  // Cerrar y olvidar cualquier handle obsoleto de intentos anteriores.
  // Sin esto, Chrome puede mantener el device "open" entre reintentos
  // aunque la interfaz nunca se haya reclamado correctamente.
  const previos = await navigator.usb.getDevices();
  for (const d of previos) {
    if (d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID) {
      if (d.opened) { try { await d.close(); } catch { /* ignorar */ } }
      try { await d.forget(); } catch { /* ignorar */ }
    }
  }

  const dev = await navigator.usb.requestDevice({
    filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }],
  });

  await dev.open();

  // Pequeña pausa: algunos SO tardan en propagar el cambio de driver
  await delay(300);

  if (dev.configuration === null) {
    try { await dev.selectConfiguration(1); } catch { /* ya configurado */ }
  }

  // Construir diagnóstico detallado por interfaz
  const interfaces = dev.configuration?.interfaces ?? [];

  if (interfaces.length === 0) {
    await dev.close().catch(() => {});
    throw new Error(
      "WBIOFAIL: El lector abrió pero no expone interfaces. " +
      "Asegúrate de que Zadig instaló WinUSB en 'U.are.U 4500' (no en una subinterfaz). " +
      "Prueba desconectar el lector, abrir Zadig con WbioSrvc detenido y reinstalar.",
    );
  }

  const intentos: string[] = [];
  let claimedNum = -1;

  for (const iface of interfaces) {
    const n = iface.interfaceNumber;
    try {
      await dev.claimInterface(n);
      claimedNum = n;
      break;
    } catch (e: unknown) {
      const reason = e instanceof Error ? e.message : String(e);
      intentos.push(`  Interfaz ${n}: ${reason}`);
    }
  }

  if (claimedNum === -1) {
    await dev.close().catch(() => {});
    // Incluir el detalle de cada fallo para diagnóstico
    const detalle = intentos.join("\n");
    throw new Error(
      `WBIOFAIL: No se pudo reclamar ninguna de las ${interfaces.length} interfaz(ces).\n${detalle}`,
    );
  }

  // Dejar el sensor en reposo antes de empezar
  try { await writeReg(dev, REG_MODE, MODE_IDLE); } catch { /* ignorar en init */ }

  return dev;
}

/** Libera la interfaz y cierra el dispositivo de forma segura. */
export async function cerrarLector(dev: USBDevice): Promise<void> {
  try { await writeReg(dev, REG_MODE, MODE_IDLE); } catch { /* ignorar */ }
  for (const iface of dev.configuration?.interfaces ?? []) {
    try { await dev.releaseInterface(iface.interfaceNumber); } catch { /* ignorar */ }
  }
  try { await dev.close(); }   catch { /* ignorar */ }
  try { await dev.forget(); }  catch { /* ignorar */ } // limpia permisos de sesión
}

/**
 * Espera a que el usuario coloque el dedo y captura la imagen.
 *
 * @param dev       Dispositivo retornado por `abrirLector()`
 * @param onStatus  Callback llamado cuando cambia la fase interna
 * @param signal    AbortSignal opcional para cancelar la operación
 * @returns         Buffer grayscale de `IMG_WIDTH × IMG_HEIGHT` bytes
 */
export async function capturarHuella(
  dev: USBDevice,
  onStatus: (s: "esperando" | "leyendo") => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const IMG_SIZE = IMG_WIDTH * IMG_HEIGHT;

  // 1 ── Activar modo "esperar dedo"
  await writeReg(dev, REG_MODE, MODE_AWAIT_ON);
  onStatus("esperando");

  // 2 ── Sondear status hasta detectar dedo (máximo 15 s)
  let detected = false;
  for (let i = 0; i < 150; i++) {
    if (signal?.aborted) throw new DOMException("Cancelado por el usuario", "AbortError");
    await delay(100);
    const st = await readReg(dev, REG_STATUS);
    if (st[0] & 0x01) { detected = true; break; }
  }

  if (!detected) {
    await writeReg(dev, REG_MODE, MODE_IDLE);
    throw new Error("Tiempo agotado: no se detectó dedo en 15 segundos.");
  }

  // 3 ── Disparar captura
  await writeReg(dev, REG_MODE, MODE_CAPTURE);
  onStatus("leyendo");

  // 4 ── Leer imagen completa en bloques bulk
  const image  = new Uint8Array(IMG_SIZE);
  let   offset = 0;

  while (offset < IMG_SIZE) {
    if (signal?.aborted) throw new DOMException("Cancelado por el usuario", "AbortError");
    const toRead = Math.min(4096, IMG_SIZE - offset);
    const res    = await dev.transferIn(EP_DATA_IN, toRead);
    if (res.status !== "ok" || !res.data)
      throw new Error("Error leyendo imagen del sensor.");
    const chunk = new Uint8Array(res.data.buffer, 0, res.data.byteLength);
    image.set(chunk, offset);
    offset += chunk.byteLength;
  }

  // 5 ── Volver a reposo
  await writeReg(dev, REG_MODE, MODE_IDLE);
  return image;
}

/** Calcula el SHA-256 hexadecimal de la imagen cruda. */
export async function hashHuella(data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Dibuja el buffer grayscale sobre un elemento `<canvas>`.
 * Reescala el canvas a las dimensiones exactas de la imagen.
 */
export function renderizarHuella(canvas: HTMLCanvasElement, data: Uint8Array): void {
  canvas.width  = IMG_WIDTH;
  canvas.height = IMG_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const img = ctx.createImageData(IMG_WIDTH, IMG_HEIGHT);
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    img.data[i * 4]     = v;   // R
    img.data[i * 4 + 1] = v;   // G
    img.data[i * 4 + 2] = v;   // B
    img.data[i * 4 + 3] = 255; // A
  }
  ctx.putImageData(img, 0, 0);
}
