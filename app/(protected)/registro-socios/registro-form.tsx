"use client";

import { useActionState, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { registrarSocio, verificarCurp, verificarRfc } from "./actions";
import { registroSocioSchema } from "./schema";
import { DocumentUpload } from "@/components/document-upload";
import type { RegistroResult } from "./actions";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full items-center justify-center rounded border border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
      <span className="text-sm text-zinc-500">Cargando mapa...</span>
    </div>
  ),
});

const inputBase =
  "w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-black outline-none transition-colors focus:ring-2 dark:bg-zinc-900 dark:text-zinc-50";
const inputNormal =
  `${inputBase} border-zinc-300 focus:border-blue-500 focus:ring-blue-500/20 dark:border-zinc-700`;
const inputError =
  `${inputBase} border-red-400 focus:border-red-500 focus:ring-red-500/20`;
const inputSuccess =
  `${inputBase} border-green-400 focus:border-green-500 focus:ring-green-500/20`;

const labelClass =
  "mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300";

function FieldError({ errors }: { errors?: string[] }) {
  if (!errors || errors.length === 0) return null;
  return (
    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
      {errors[0]}
    </p>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-b border-zinc-200 pb-2 dark:border-zinc-700">
      <h3 className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
        {children}
      </h3>
    </div>
  );
}

async function submitAction(
  _prev: RegistroResult,
  formData: FormData
): Promise<RegistroResult> {
  return registrarSocio(formData);
}

interface RegistroFormProps {
  folioInicial: string;
  isModal?: boolean;
  onSuccess?: () => void;
}

export function RegistroForm({ folioInicial, isModal, onSuccess }: RegistroFormProps) {
  const [state, formAction, isPending] = useActionState(submitAction, {
    success: false,
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [huellaStatus, setHuellaStatus] = useState<"idle" | "waiting" | "scanned">("idle");
  const [huellaHash, setHuellaHash] = useState("");
  const [curpStatus, setCurpStatus] = useState<"idle" | "checking" | "valid" | "duplicate" | "error">("idle");
  const [curpMessage, setCurpMessage] = useState("");
  const [rfcStatus, setRfcStatus] = useState<"idle" | "checking" | "valid" | "duplicate" | "error">("idle");
  const [rfcMessage, setRfcMessage] = useState("");
  const [latitud, setLatitud] = useState<number | null>(null);
  const [longitud, setLongitud] = useState<number | null>(null);
  const [geocodedPosition, setGeocodedPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [geocoding, setGeocoding] = useState(false);

  const allErrors = { ...fieldErrors, ...state.fieldErrors };

  const validateField = (name: string, value: string) => {
    const testObj: Record<string, unknown> = {
      folio: folioInicial,
      nombre: "",
      apellidos: "",
      curp: "",
      fecha_nacimiento: "2000-01-01",
      domicilio: "",
      telefono: "",
      [name]: value,
    };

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

  const handleCurpBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const value = e.target.value.trim().toUpperCase();
    validateField("curp", value);

    if (value.length !== 18) {
      setCurpStatus("idle");
      setCurpMessage("");
      return;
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

  const handleDomicilioBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    handleBlur(e);
    const address = e.target.value.trim();
    if (address.length < 5) return;

    setGeocoding(true);
    try {
      const geocoder = new google.maps.Geocoder();
      const result = await geocoder.geocode({ address });
      if (result.results.length > 0) {
        const location = result.results[0].geometry.location;
        const lat = location.lat();
        const lng = location.lng();
        setLatitud(lat);
        setLongitud(lng);
        setGeocodedPosition({ lat, lng });
      }
    } catch {
      // Geocoding failed silently — user can still click the map
    } finally {
      setGeocoding(false);
    }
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
    return inputNormal;
  };

  if (state.success) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-10 text-center dark:border-green-800 dark:bg-green-950">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-900">
          <svg className="h-8 w-8 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="mb-2 text-xl font-semibold text-green-800 dark:text-green-200">
          Socio registrado exitosamente
        </h2>
        <p className="mb-6 text-green-700 dark:text-green-300">
          Folio asignado: <span className="font-bold">{state.folio}</span>
        </p>
        {isModal && onSuccess ? (
          <button
            type="button"
            onClick={onSuccess}
            className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            Cerrar
          </button>
        ) : (
          <a
            href="/registro-socios"
            className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            Registrar otro socio
          </a>
        )}
      </div>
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
        <SectionTitle>Folio de registro</SectionTitle>
        <div>
          <label className={labelClass}>Folio asignado</label>
          <input
            type="text"
            name="folio"
            value={folioInicial}
            readOnly
            className={`${inputBase} cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400`}
          />
          <p className="mt-1 text-xs text-zinc-400">Se asigna automáticamente.</p>
        </div>
      </section>

      {/* ── Sección 2: Datos Personales ── */}
      <section className="space-y-4">
        <SectionTitle>Datos personales</SectionTitle>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nombre" className={labelClass}>
              Nombre(s) <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="nombre"
              name="nombre"
              placeholder="Ej. Juan Carlos"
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
              placeholder="Ej. López Camacho"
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
              <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-zinc-400" />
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
            <label htmlFor="fecha_nacimiento" className={labelClass}>
              Fecha de nacimiento <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              id="fecha_nacimiento"
              name="fecha_nacimiento"
              required
              onBlur={handleBlur}
              className={getInputClass("fecha_nacimiento")}
            />
            <FieldError errors={allErrors.fecha_nacimiento} />
          </div>
        </div>

        <div>
          <label htmlFor="domicilio" className={labelClass}>
            Domicilio <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            id="domicilio"
            name="domicilio"
            placeholder="Calle, número, colonia, municipio"
            required
            onBlur={handleDomicilioBlur}
            className={getInputClass("domicilio")}
          />
          {geocoding && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-blue-400" />
              Buscando ubicación en el mapa...
            </p>
          )}
          <FieldError errors={allErrors.domicilio} />
        </div>

              {/* ── Sección 6: Ubicación ── */}
      <section className="space-y-4">
        <SectionTitle>Ubicación de la toma de agua</SectionTitle>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
        <SectionTitle>Información de contacto</SectionTitle>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="telefono" className={labelClass}>
              Teléfono (10 dígitos) <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              id="telefono"
              name="telefono"
              placeholder="Ej. 5512345678"
              required
              maxLength={10}
              onBlur={handleBlur}
              className={getInputClass("telefono")}
            />
            <FieldError errors={allErrors.telefono} />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>
              Email <span className="text-zinc-400 text-xs font-normal">(opcional)</span>
            </label>
            <input
              type="email"
              id="email"
              name="email"
              placeholder="correo@ejemplo.com"
              onBlur={handleBlur}
              className={getInputClass("email")}
            />
            <FieldError errors={allErrors.email} />
          </div>
        </div>

        <div className="max-w-xs">
          <label htmlFor="rfc" className={labelClass}>
            RFC <span className="text-zinc-400 text-xs font-normal">(opcional)</span>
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
            <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-zinc-400" />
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
        <SectionTitle>Documentos</SectionTitle>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
        <SectionTitle>Datos biométricos</SectionTitle>

        <div>
          <label className={labelClass}>
            Huella dactilar <span className="text-zinc-400 text-xs font-normal">(opcional)</span>
          </label>
          <input type="hidden" name="huella_hash" value={huellaHash} />
          {huellaStatus === "idle" && (
            <button
              type="button"
              onClick={() => setHuellaStatus("waiting")}
              className="flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 11c0-1.1.9-2 2-2s2 .9 2 2-2 4-2 4m-4-4c0-2.2 1.8-4 4-4s4 1.8 4 4m-8 0c0-3.3 2.7-6 6-6s6 2.7 6 6" />
              </svg>
              Conectar dispositivo de huella
            </button>
          )}
          {huellaStatus === "waiting" && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-amber-500" />
              Esperando dispositivo... Coloque el dedo en el scanner
            </div>
          )}
          {huellaStatus === "scanned" && (
            <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-700 dark:border-green-700 dark:bg-green-950 dark:text-green-300">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              Huella escaneada correctamente
            </div>
          )}
        </div>
      </section>

      {/* ── Submit ── */}
      <div className="border-t border-zinc-200 pt-6 dark:border-zinc-700">
        <button
          type="submit"
          disabled={isPending || curpStatus === "duplicate" || rfcStatus === "duplicate"}
          className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? (
            <span className="flex items-center justify-center gap-2">
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Registrando socio...
            </span>
          ) : (
            "Registrar socio"
          )}
        </button>
      </div>
    </form>
  );
}
