"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { registrarSocio, verificarCurp, verificarRfc, verificarEmail } from "./actions";
import { registroSocioSchema } from "./schema";
import { DocumentUpload } from "@/components/document-upload";
import { Button } from "@/components/ui/button";
import { SectionDivider } from "@/components/ui/section-divider";
import { DatePicker } from "@/components/ui/date-picker";
import type { RegistroResult, CredencialesAcceso } from "./actions";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full items-center justify-center rounded border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.03]">
      <span className="text-sm text-slate-500">Cargando mapa...</span>
    </div>
  ),
});

// navigator.usb sólo existe en el cliente — importar sin SSR
const HuellaCapture = dynamic(
  () => import("./huella-capture").then((m) => ({ default: m.HuellaCapture })),
  { ssr: false },
);

const inputBase =
  "w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:ring-1 dark:bg-[var(--panel-bg)] dark:text-slate-200";
const inputNormal =
  `${inputBase} border-slate-200 focus:border-cyan-400 focus:ring-cyan-400/30 dark:border-white/10`;
const inputError =
  `${inputBase} border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500/20`;
const inputSuccess =
  `${inputBase} border-green-400 focus:border-green-500 focus:ring-1 focus:ring-green-500/20`;

const labelClass =
  "mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300";

function FieldError({ errors }: { errors?: string[] }) {
  if (!errors || errors.length === 0) return null;
  return (
    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
      {errors[0]}
    </p>
  );
}


async function submitAction(
  _prev: RegistroResult,
  formData: FormData
): Promise<RegistroResult> {
  return registrarSocio(formData);
}

// ── Tarjeta de credenciales imprimible ────────────────────────────────────────

function CredencialesCard({
  credenciales,
  onClose,
}: {
  credenciales: CredencialesAcceso;
  onClose?: () => void;
}) {
  const esSintetico = credenciales.emailAcceso.endsWith("@bunker.local");
  // Si no tiene correo real, el usuario inicia sesión con su folio
  const usuarioLogin = esSintetico ? credenciales.folio : credenciales.emailAcceso;

  return (
    <div className="space-y-4">
      {/* Encabezado de éxito */}
      <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 dark:border-green-800/50 dark:bg-green-950/40">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 dark:bg-green-900">
          <svg className="h-4 w-4 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </span>
        <p className="text-sm font-semibold text-green-800 dark:text-green-200">
          Socio registrado exitosamente
        </p>
      </div>

      {/* Tarjeta imprimible */}
      <div
        id="credencial-imprimible"
        className="rounded-xl border-2 border-slate-300 bg-white p-6 dark:border-white/20 dark:bg-[var(--panel-bg)]"
      >
        {/* Cabecera de la tarjeta */}
        <div className="mb-4 flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-white/10">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-100 dark:bg-cyan-900/40">
            <span className="material-symbols-outlined text-xl text-cyan-600 dark:text-cyan-400">water_drop</span>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Sistema Hydra</p>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Credencial de acceso — Portal Ciudadano</p>
          </div>
        </div>

        {/* Datos del socio */}
        <div className="mb-4 space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">Nombre</span>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {credenciales.nombre} {credenciales.apellidos}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">Folio</span>
            <span className="font-mono text-sm font-bold text-cyan-700 dark:text-cyan-400">{credenciales.folio}</span>
          </div>
        </div>

        {/* Credenciales de acceso */}
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/40 dark:bg-amber-950/30">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-amber-700 dark:text-amber-400">
            Datos de acceso al portal
          </p>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-4">
              <span className="shrink-0 text-xs text-amber-700/70 dark:text-amber-400/70">
                {esSintetico ? "Folio (usuario)" : "Correo"}
              </span>
              <span className="font-mono text-sm font-semibold text-amber-900 dark:text-amber-200 break-all text-right">
                {usuarioLogin}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <span className="shrink-0 text-xs text-amber-700/70 dark:text-amber-400/70">Contraseña temporal</span>
              <span className="font-mono text-lg font-black tracking-widest text-amber-900 dark:text-amber-200">
                {credenciales.password}
              </span>
            </div>
          </div>
        </div>

        {/* Aviso */}
        <p className="mt-3 text-[10px] text-slate-400 dark:text-slate-500">
          {esSintetico
            ? "⚠ Sin correo registrado — iniciar sesión con el folio. Cambiar contraseña al ingresar por primera vez."
            : "⚠ Contraseña temporal. Cambiar al ingresar por primera vez al portal ciudadano."}
        </p>
      </div>

      {/* Acciones */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="default"
          className="flex-1 gap-2"
          onClick={() => {
            const el = document.getElementById("credencial-imprimible");
            if (!el) return;
            const original = document.body.innerHTML;
            document.body.innerHTML = el.outerHTML;
            window.print();
            document.body.innerHTML = original;
            window.location.reload();
          }}
        >
          <span className="material-symbols-outlined text-base">print</span>
          Imprimir credencial
        </Button>
        {onClose ? (
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
            Cerrar
          </Button>
        ) : (
          <Button type="button" variant="outline" className="flex-1" onClick={() => window.location.href = "/registro-socios"}>
            Registrar otro socio
          </Button>
        )}
      </div>
    </div>
  );
}

interface RegistroFormProps {
  isModal?: boolean;
  onSuccess?: () => void;
}

export function RegistroForm({ isModal, onSuccess }: RegistroFormProps) {
  const [state, formAction, isPending] = useActionState(submitAction, {
    success: false,
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [huellaHash, setHuellaHash] = useState("");
  const [curpStatus, setCurpStatus] = useState<"idle" | "checking" | "valid" | "duplicate" | "error">("idle");
  const [curpMessage, setCurpMessage] = useState("");
  const [rfcStatus, setRfcStatus] = useState<"idle" | "checking" | "valid" | "duplicate" | "error">("idle");
  const [rfcMessage, setRfcMessage] = useState("");
  const [emailStatus, setEmailStatus] = useState<"idle" | "checking" | "valid" | "duplicate" | "error">("idle");
  const [emailMessage, setEmailMessage] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [fechaFromCurp, setFechaFromCurp] = useState(false);
  const [calleInput, setCalleInput] = useState("");
  const [latitud, setLatitud] = useState<number | null>(null);
  const [longitud, setLongitud] = useState<number | null>(null);
  const [geocodedPosition, setGeocodedPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const geocodeDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const allErrors = { ...fieldErrors, ...state.fieldErrors };

  const validateField = (name: string, value: string) => {

    const shape = registroSocioSchema.shape;
    const fieldSchema = shape[name as keyof typeof shape];
    if (!fieldSchema) return;

    const result = fieldSchema.safeParse(value);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (result.success) {
        delete next[name];
      } else {
        next[name] = result.error.issues.map((i) => i.message);
      }
      return next;
    });
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (!value.trim()) return;
    validateField(name, value.trim());
  };

  // Extrae YYYY-MM-DD de la CURP (posiciones 4-9 = YYMMDD)
  function fechaDeCurp(curp: string): string | null {
    if (curp.length !== 18) return null;
    const yy = parseInt(curp.slice(4, 6), 10);
    const mm = parseInt(curp.slice(6, 8), 10);
    const dd = parseInt(curp.slice(8, 10), 10);
    if (isNaN(yy) || isNaN(mm) || isNaN(dd)) return null;
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const currentYY = new Date().getFullYear() - 2000;
    const yyyy = yy <= currentYY ? 2000 + yy : 1900 + yy;
    return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  }

  const handleCurpBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const value = e.target.value.trim().toUpperCase();
    validateField("curp", value);

    if (value.length !== 18) {
      setCurpStatus("idle");
      setCurpMessage("");
      return;
    }

    // Auto-fill fecha de nacimiento desde CURP
    const fechaExtraida = fechaDeCurp(value);
    if (fechaExtraida) {
      setFechaNacimiento(fechaExtraida);
      setFechaFromCurp(true);
      validateField("fecha_nacimiento", fechaExtraida);
    } else {
      setFechaFromCurp(false);
    }

    setCurpStatus("checking");
    setCurpMessage("");

    const result = await verificarCurp(value);

    if (result.error) {
      setCurpStatus("error");
      setCurpMessage(result.error);
    } else if (result.existe) {
      setCurpStatus("duplicate");
      setCurpMessage("Este CURP ya se encuentra registrado en el sistema.");
    } else {
      setCurpStatus("valid");
      setCurpMessage("CURP disponible.");
    }
  };

  const handleRfcBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const value = e.target.value.trim().toUpperCase();
    if (value) validateField("rfc", value);

    if (value.length < 12) {
      setRfcStatus("idle");
      setRfcMessage("");
      return;
    }

    setRfcStatus("checking");
    setRfcMessage("");

    const result = await verificarRfc(value);

    if (result.error) {
      setRfcStatus("error");
      setRfcMessage(result.error);
    } else if (result.existe) {
      setRfcStatus("duplicate");
      setRfcMessage("Este RFC ya se encuentra registrado en el sistema.");
    } else {
      setRfcStatus("valid");
      setRfcMessage("RFC disponible.");
    }
  };

  const handleEmailBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const value = e.target.value.trim().toLowerCase();
    if (value) validateField("email", value);

    if (!value || !value.includes("@")) {
      setEmailStatus("idle");
      setEmailMessage("");
      return;
    }

    setEmailStatus("checking");
    setEmailMessage("");

    const result = await verificarEmail(value);

    if (result.error) {
      setEmailStatus("error");
      setEmailMessage(result.error);
    } else if (result.existe) {
      setEmailStatus("duplicate");
      setEmailMessage("Este correo ya está registrado en el sistema.");
    } else {
      setEmailStatus("valid");
      setEmailMessage("Correo disponible.");
    }
  };

  const SUFIJO_DOMICILIO = ", Cazadero, San Juan del Río, Qro. 76838";

  // Geocoding debounced — se dispara mientras el usuario escribe (700ms)
  const handleCalleChange = (calle: string) => {
    setCalleInput(calle);
    if (geocodeDebounce.current) clearTimeout(geocodeDebounce.current);
    if (calle.trim().length < 3) return;
    geocodeDebounce.current = setTimeout(async () => {
      const domicilioCompleto = calle.trim() + SUFIJO_DOMICILIO;
      setGeocoding(true);
      try {
        const geocoder = new google.maps.Geocoder();
        const result = await geocoder.geocode({ address: domicilioCompleto });
        if (result.results.length > 0) {
          const loc = result.results[0].geometry.location;
          const lat = loc.lat();
          const lng = loc.lng();
          setLatitud(lat);
          setLongitud(lng);
          setGeocodedPosition({ lat, lng });
        }
      } catch { /* silent — usuario puede usar el mapa */ }
      finally { setGeocoding(false); }
    }, 700);
  };

  // Validación al salir del campo
  const handleCalleBlur = (calle: string) => {
    validateField("domicilio", calle.trim() + SUFIJO_DOMICILIO);
  };

  const handleLocationSelect = useCallback((lat: number, lng: number) => {
    setLatitud(lat);
    setLongitud(lng);
  }, []);

  const getInputClass = (name: string) => {
    if (allErrors[name]) return inputError;
    if (name === "curp" && curpStatus === "duplicate") return inputError;
    if (name === "curp" && curpStatus === "valid") return inputSuccess;
    if (name === "rfc" && rfcStatus === "duplicate") return inputError;
    if (name === "rfc" && rfcStatus === "valid") return inputSuccess;
    if (name === "email" && emailStatus === "duplicate") return inputError;
    if (name === "email" && emailStatus === "valid") return inputSuccess;
    return inputNormal;
  };

  if (state.success && state.credenciales) {
    return (
      <CredencialesCard
        credenciales={state.credenciales}
        onClose={isModal && onSuccess ? onSuccess : undefined}
      />
    );
  }

  return (
    <form action={formAction} className="space-y-8">
      {state.error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950">
          <svg className="mt-0.5 h-5 w-5 shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-sm text-red-700 dark:text-red-300">{state.error}</p>
        </div>
      )}

      {/* ── Sección 1: Información del Folio ── */}
      <section className="space-y-4">
        <SectionDivider icon="tag" label="Folio de registro" />
        <div>
          <label className={labelClass}>Folio asignado</label>
          <input
            type="text"
            value="CZD-••••-••••••  (se genera al registrar)"
            readOnly
            className={`${inputBase} cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-500 font-mono text-xs`}
          />
          <p className="mt-1 text-xs text-slate-400">Se genera automáticamente con tus iniciales al guardar.</p>
        </div>
      </section>

      {/* ── Sección 2: Datos Personales ── */}
      <section className="space-y-4">
        <SectionDivider icon="person" label="Datos personales" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nombre" className={labelClass}>
              Nombre(s) <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="nombre"
              name="nombre"
              placeholder="Ej. María Guadalupe"
              required
              onBlur={handleBlur}
              className={getInputClass("nombre")}
            />
            <FieldError errors={allErrors.nombre} />
          </div>
          <div>
            <label htmlFor="apellidos" className={labelClass}>
              Apellidos <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="apellidos"
              name="apellidos"
              placeholder="Ej. Carro Pérez"
              required
              onBlur={handleBlur}
              className={getInputClass("apellidos")}
            />
            <FieldError errors={allErrors.apellidos} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="curp" className={labelClass}>
              CURP <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="curp"
              name="curp"
              placeholder="18 caracteres"
              required
              maxLength={18}
              onBlur={handleCurpBlur}
              className={getInputClass("curp")}
              style={{ textTransform: "uppercase" }}
            />
            {curpStatus === "checking" && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-slate-400" />
                Verificando disponibilidad...
              </p>
            )}
            {curpStatus === "duplicate" && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{curpMessage}</p>
            )}
            {curpStatus === "valid" && !allErrors.curp && (
              <p className="mt-1 flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                {curpMessage}
              </p>
            )}
            {curpStatus === "error" && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{curpMessage}</p>
            )}
            <FieldError errors={allErrors.curp} />
          </div>
          <div>
            <label htmlFor="fecha_nacimiento" className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              <span>Fecha de nacimiento <span className="text-red-500">*</span></span>
              {fechaFromCurp && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0C6D8C]/10 dark:bg-[#1592AB]/15 px-2 py-0.5 text-[10px] font-semibold text-[#0C6D8C] dark:text-[#5bc8e8] ring-1 ring-[#0C6D8C]/20 dark:ring-[#1592AB]/20">
                  <span className="material-symbols-outlined text-[12px]">lock</span>
                  Extraída del CURP
                </span>
              )}
            </label>
            <DatePicker
              id="fecha_nacimiento"
              name="fecha_nacimiento"
              required
              disabled={fechaFromCurp}
              value={fechaNacimiento}
              maxDate={new Date().toISOString().split("T")[0]}
              minYear={1920}
              onChange={(iso) => {
                setFechaNacimiento(iso);
                validateField("fecha_nacimiento", iso);
              }}
              error={allErrors.fecha_nacimiento?.[0]}
            />
          </div>
        </div>

        <div>
          <label htmlFor="domicilio" className={labelClass}>
            Calle y número <span className="text-red-500">*</span>
          </label>
          {/* Hidden input que envía la dirección completa al server */}
          <input type="hidden" name="domicilio" value={calleInput ? calleInput.trim() + SUFIJO_DOMICILIO : ""} />
          <input
            type="text"
            id="domicilio"
            value={calleInput}
            onChange={(e) => handleCalleChange(e.target.value)}
            onBlur={(e) => handleCalleBlur(e.target.value)}
            placeholder="Ej. Los Basurto #6"
            required
            className={getInputClass("domicilio")}
          />
          {/* Sufijo fijo visible */}
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="material-symbols-outlined text-[14px] text-cyan-500">add_location</span>
            <span>
              {calleInput.trim() ? (
                <><span className="font-medium text-slate-700 dark:text-slate-300">{calleInput.trim()}</span>{SUFIJO_DOMICILIO}</>
              ) : (
                <>Se guardará como: [calle]{SUFIJO_DOMICILIO}</>
              )}
            </span>
          </p>
          {geocoding && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
              Buscando ubicación en el mapa...
            </p>
          )}
          <FieldError errors={allErrors.domicilio} />
        </div>

              {/* ── Sección 6: Ubicación ── */}
      <section className="space-y-4">
        <SectionDivider icon="location_on" label="Ubicación de la toma de agua" />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Haz clic en el mapa para marcar la ubicación exacta de la toma del socio.
        </p>
        <LocationMap onLocationSelect={handleLocationSelect} externalPosition={geocodedPosition} />
        <input type="hidden" name="latitud" value={latitud ?? ""} />
        <input type="hidden" name="longitud" value={longitud ?? ""} />
        {latitud !== null && longitud !== null && (
          <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 dark:border-green-800 dark:bg-green-950">
            <svg className="h-4 w-4 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <p className="text-xs text-green-700 dark:text-green-300">
              Coordenadas: <span className="font-mono font-medium">{latitud.toFixed(6)}, {longitud.toFixed(6)}</span>
            </p>
          </div>
        )}
      </section>
      </section>

      {/* ── Sección 3: Contacto ── */}
      <section className="space-y-4">
        <SectionDivider icon="contact_phone" label="Información de contacto" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="telefono" className={labelClass}>
              Teléfono (10 dígitos){" "}
              <span className="text-slate-400 text-xs font-normal">(opcional)</span>
            </label>
            <input
              type="tel"
              id="telefono"
              name="telefono"
              placeholder="Ej. 5512345678"
              maxLength={10}
              onBlur={handleBlur}
              className={getInputClass("telefono")}
            />
            <FieldError errors={allErrors.telefono} />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>
              Email <span className="text-slate-400 text-xs font-normal">(opcional)</span>
            </label>
            <input
              type="email"
              id="email"
              name="email"
              placeholder="correo@ejemplo.com"
              onBlur={handleEmailBlur}
              className={getInputClass("email")}
            />
            {emailStatus === "checking" && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-slate-400" />
                Verificando disponibilidad...
              </p>
            )}
            {emailStatus === "duplicate" && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{emailMessage}</p>
            )}
            {emailStatus === "valid" && !allErrors.email && (
              <p className="mt-1 flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                {emailMessage}
              </p>
            )}
            {emailStatus === "error" && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{emailMessage}</p>
            )}
            <FieldError errors={allErrors.email} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ocupacion" className={labelClass}>
              Ocupación <span className="text-slate-400 text-xs font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              id="ocupacion"
              name="ocupacion"
              placeholder="Ej. Agricultor, Comerciante, Ama de casa"
              className={inputNormal}
            />
          </div>
          <div>
            <label htmlFor="estado_civil" className={labelClass}>
              Estado Civil <span className="text-slate-400 text-xs font-normal">(opcional)</span>
            </label>
            <select id="estado_civil" name="estado_civil" className={inputNormal}>
              <option value="">Seleccionar...</option>
              <option value="Soltero/a">Soltero/a</option>
              <option value="Casado/a">Casado/a</option>
              <option value="Divorciado/a">Divorciado/a</option>
              <option value="Viudo/a">Viudo/a</option>
              <option value="Unión libre">Unión libre</option>
            </select>
          </div>
        </div>

        <div className="max-w-xs">
          <label htmlFor="rfc" className={labelClass}>
            RFC <span className="text-slate-400 text-xs font-normal">(opcional)</span>
          </label>
          <input
            type="text"
            id="rfc"
            name="rfc"
            placeholder="12-13 caracteres"
            maxLength={13}
            onBlur={handleRfcBlur}
            className={getInputClass("rfc")}
            style={{ textTransform: "uppercase" }}
          />
          {rfcStatus === "checking" && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-slate-400" />
              Verificando disponibilidad...
            </p>
          )}
          {rfcStatus === "duplicate" && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{rfcMessage}</p>
          )}
          {rfcStatus === "valid" && !allErrors.rfc && (
            <p className="mt-1 flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              {rfcMessage}
            </p>
          )}
          {rfcStatus === "error" && (
            <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{rfcMessage}</p>
          )}
          <FieldError errors={allErrors.rfc} />
        </div>
      </section>

      {/* ── Sección 4: Documentos ── */}
      <section className="space-y-4">
        <SectionDivider icon="folder_open" label="Documentos" />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Sube los documentos del socio en formato PDF o imagen (JPG, PNG). Puedes arrastrar archivos o hacer clic para seleccionarlos.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <DocumentUpload name="acta_nacimiento" label="Acta de nacimiento" />
          <DocumentUpload name="ine" label="INE" />
          <DocumentUpload name="documento_curp" label="Documento CURP" />
        </div>
      </section>

      {/* ── Sección 5: Biometría ── */}
      <section className="space-y-4">
        <SectionDivider icon="fingerprint" label="Datos biométricos" />

        <div>
          <label className={labelClass}>
            Huella dactilar <span className="text-slate-400 text-xs font-normal">(opcional)</span>
          </label>
          <input type="hidden" name="huella_hash" value={huellaHash} />
          <HuellaCapture
            onCapture={setHuellaHash}
            onClear={() => setHuellaHash("")}
          />
        </div>
      </section>

      {/* ── Submit ── */}
      <div className="border-t border-slate-200 pt-6 dark:border-white/[0.06]">
        <Button
          type="submit"
          isLoading={isPending}
          disabled={curpStatus === "duplicate" || rfcStatus === "duplicate" || emailStatus === "duplicate"}
          className="w-full h-11"
        >
          Registrar socio
        </Button>
      </div>
    </form>
  );
}
