"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DocumentUpload } from "@/components/document-upload";
import LocationMap from "@/app/(protected)/registro-socios/location-map";
import FirmaDigital from "./firma-digital";
import {
  buscarSocios,
  registrarContrato,
  type SocioBusqueda,
  type ContratoResult,
} from "./actions";

interface RegistroContratoModalProps {
  open: boolean;
  onClose: () => void;
  numeroContrato: string;
  onSuccess: () => void;
}

// ── SVG Icons ──

function IconContrato() {
  return (
    <svg className="h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  );
}

function IconUbicacion() {
  return (
    <svg className="h-4 w-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
    </svg>
  );
}

function IconMedidor() {
  return (
    <svg className="h-4 w-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function IconSocio() {
  return (
    <svg className="h-4 w-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
    </svg>
  );
}

function IconFirma() {
  return (
    <svg className="h-4 w-4 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
    </svg>
  );
}

function IconPdf() {
  return (
    <svg className="h-4 w-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  );
}

// ── Helpers ──

function SectionHeader({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
      {icon}
      {children}
    </h3>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-600 dark:text-red-400">{message}</p>;
}

const inputBase =
  "flex h-10 w-full rounded-md border bg-white px-3 py-2 text-sm placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-950 dark:placeholder:text-zinc-400";
const inputNormal =
  `${inputBase} border-zinc-200 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:focus-visible:ring-zinc-300`;
const inputError =
  `${inputBase} border-red-500 focus-visible:ring-red-500`;
const inputReadonly =
  `${inputBase} border-zinc-200 bg-zinc-50 cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-800`;

export default function RegistroContratoModal({
  open,
  onClose,
  numeroContrato,
  onSuccess,
}: RegistroContratoModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ContratoResult | null>(null);

  // Socio search
  const [socioQuery, setSocioQuery] = useState("");
  const [socioResults, setSocioResults] = useState<SocioBusqueda[]>([]);
  const [selectedSocio, setSelectedSocio] = useState<SocioBusqueda | null>(null);
  const [searchingSocios, setSearchingSocios] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Location
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Firma
  const [firmaBase64, setFirmaBase64] = useState<string | null>(null);

  // Geocoding
  const [address, setAddress] = useState("");
  const [mapPosition, setMapPosition] = useState<{ lat: number; lng: number } | null>(null);

  // Lectura inicial (controlled)
  const [lecturaInicial, setLecturaInicial] = useState("0");

  // Field errors (client-side)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});

  const handleSocioSearch = useCallback((query: string) => {
    setSocioQuery(query);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (query.trim().length < 2) {
      setSocioResults([]);
      return;
    }

    setSearchingSocios(true);
    searchTimeout.current = setTimeout(async () => {
      const results = await buscarSocios(query);
      setSocioResults(results);
      setSearchingSocios(false);
    }, 300);
  }, []);

  const handleSelectSocio = useCallback((socio: SocioBusqueda) => {
    setSelectedSocio(socio);
    setSocioQuery("");
    setSocioResults([]);
    setClientErrors((prev) => {
      const next = { ...prev };
      delete next.citizen_id;
      return next;
    });
  }, []);

  const handleLocationSelect = useCallback((lat: number, lng: number) => {
    setCoords({ lat, lng });
  }, []);

  const handleAddressBlur = useCallback(() => {
    if (!address || address.length < 5) return;
    if (typeof window === "undefined" || !window.google) return;

    const geocoder = new window.google.maps.Geocoder();
    geocoder.geocode({ address }, (results, status) => {
      if (status === "OK" && results && results[0]) {
        const loc = results[0].geometry.location;
        const pos = { lat: loc.lat(), lng: loc.lng() };
        setMapPosition(pos);
        setCoords(pos);
      }
    });
  }, [address]);

  // Validaciones en tiempo real
  const validateAddress = useCallback((value: string) => {
    setClientErrors((prev) => {
      const next = { ...prev };
      if (value.length > 0 && value.length < 5) {
        next.direccion_suministro = "La dirección debe tener al menos 5 caracteres.";
      } else {
        delete next.direccion_suministro;
      }
      return next;
    });
  }, []);

  const validateNumeroSerie = useCallback((value: string) => {
    setClientErrors((prev) => {
      const next = { ...prev };
      if (value.length > 0 && !/^[A-Za-z0-9\-]+$/.test(value)) {
        next.numero_serie = "Solo letras, números y guiones.";
      } else {
        delete next.numero_serie;
      }
      return next;
    });
  }, []);

  const handleLecturaChange = useCallback((value: string) => {
    // Allow empty, or valid numbers (with optional decimal)
    if (value === "") {
      setLecturaInicial("");
      return;
    }
    if (/^\d*\.?\d*$/.test(value)) {
      setLecturaInicial(value);
    }
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();

      // Client-side validation before submit
      const errors: Record<string, string> = {};
      if (!address || address.trim().length < 5) {
        errors.direccion_suministro = "La dirección es obligatoria (mínimo 5 caracteres).";
      }
      if (!selectedSocio) {
        errors.citizen_id = "Debe seleccionar un socio.";
      }

      const formData = new FormData(e.currentTarget);
      const numSerie = (formData.get("numero_serie") as string) || "";
      if (!numSerie.trim()) {
        errors.numero_serie = "El número de serie es obligatorio.";
      } else if (!/^[A-Za-z0-9\-]+$/.test(numSerie)) {
        errors.numero_serie = "Solo letras, números y guiones.";
      }

      if (Object.keys(errors).length > 0) {
        setClientErrors(errors);
        return;
      }

      // Add hidden fields
      if (selectedSocio) {
        formData.set("citizen_id", selectedSocio.id);
      }
      if (coords) {
        formData.set("latitud", coords.lat.toString());
        formData.set("longitud", coords.lng.toString());
      }
      if (firmaBase64) {
        formData.set("firma_base64", firmaBase64);
      }

      // Ensure lectura_inicial has a value
      formData.set("lectura_inicial", lecturaInicial || "0");

      startTransition(async () => {
        const res = await registrarContrato(formData);
        setResult(res);
        if (res.success) {
          onSuccess();
        }
      });
    },
    [selectedSocio, coords, firmaBase64, onSuccess, address, lecturaInicial]
  );

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setResult(null);
      setSelectedSocio(null);
      setSocioQuery("");
      setSocioResults([]);
      setCoords(null);
      setFirmaBase64(null);
      setAddress("");
      setMapPosition(null);
      setLecturaInicial("0");
      setClientErrors({});
    }
  }, [open]);

  if (!open) return null;

  // Merge errors: server-side from result + client-side
  const fieldError = (field: string) =>
    clientErrors[field] || result?.fieldErrors?.[field]?.[0];

  // Success screen
  if (result?.success) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
        <div className="mx-4 w-full max-w-lg rounded-xl bg-white p-8 text-center dark:bg-zinc-900">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-900">
            <svg className="h-8 w-8 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Contrato registrado
          </h3>
          <p className="mt-2 text-zinc-500 dark:text-zinc-400">
            Contrato <span className="font-semibold">{result.numero_contrato}</span> registrado exitosamente.
          </p>
          <Button onClick={onClose} className="mt-6">
            Cerrar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 dark:bg-zinc-900">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Nuevo Contrato
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Error message */}
        {result?.error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950">
            <svg className="mt-0.5 h-4 w-4 shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm text-red-700 dark:text-red-300">{result.error}</p>
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
          {/* Section 1: Datos del Contrato */}
          <section className="space-y-4">
            <SectionHeader icon={<IconContrato />}>Datos del contrato</SectionHeader>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Número de contrato
              </label>
              <input
                name="numero_contrato"
                defaultValue={numeroContrato}
                readOnly
                className={inputReadonly}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Dirección del suministro <span className="text-red-500">*</span>
              </label>
              <input
                name="direccion_suministro"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  validateAddress(e.target.value);
                }}
                onBlur={handleAddressBlur}
                placeholder="Calle, número, colonia, municipio"
                className={fieldError("direccion_suministro") ? inputError : inputNormal}
              />
              <FieldError message={fieldError("direccion_suministro")} />
            </div>
          </section>

          {/* Section 2: Ubicación */}
          <section className="space-y-4">
            <SectionHeader icon={<IconUbicacion />}>Ubicación</SectionHeader>
            <LocationMap
              onLocationSelect={handleLocationSelect}
              externalPosition={mapPosition}
            />
            {coords && (
              <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 dark:border-green-800 dark:bg-green-950">
                <svg className="h-4 w-4 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-xs text-green-700 dark:text-green-300">
                  Coordenadas: <span className="font-mono font-medium">{coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}</span>
                </p>
              </div>
            )}
          </section>

          {/* Section 3: Medidor */}
          <section className="space-y-4">
            <SectionHeader icon={<IconMedidor />}>Vinculación de medidor</SectionHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Número de serie <span className="text-red-500">*</span>
                </label>
                <input
                  name="numero_serie"
                  placeholder="Ej: MED-12345"
                  onChange={(e) => validateNumeroSerie(e.target.value)}
                  className={fieldError("numero_serie") ? inputError : inputNormal}
                />
                <p className="mt-1 text-xs text-zinc-400">Solo letras, números y guiones</p>
                <FieldError message={fieldError("numero_serie")} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Lectura inicial
                </label>
                <input
                  name="lectura_inicial"
                  inputMode="decimal"
                  value={lecturaInicial}
                  onFocus={(e) => {
                    if (e.target.value === "0") setLecturaInicial("");
                  }}
                  onBlur={() => {
                    if (lecturaInicial === "") setLecturaInicial("0");
                  }}
                  onChange={(e) => handleLecturaChange(e.target.value)}
                  className={inputNormal}
                />
                <p className="mt-1 text-xs text-zinc-400">Solo números (decimales permitidos)</p>
              </div>
            </div>
            <DocumentUpload
              name="foto_medidor"
              label="Foto del medidor"
              accept=".jpg,.jpeg,.png"
            />
          </section>

          {/* Section 4: Socio */}
          <section className="space-y-4">
            <SectionHeader icon={<IconSocio />}>Vinculación de socio</SectionHeader>

            {selectedSocio ? (
              <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-950">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900">
                    <svg className="h-4 w-4 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                      {selectedSocio.nombre} {selectedSocio.apellidos}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Folio: {selectedSocio.folio} | CURP: {selectedSocio.curp}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSocio(null)}
                  className="text-xs font-medium text-red-500 hover:text-red-600"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <div className="relative">
                <label className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Buscar socio (nombre, CURP o folio) <span className="text-red-500">*</span>
                </label>
                <input
                  value={socioQuery}
                  onChange={(e) => handleSocioSearch(e.target.value)}
                  placeholder="Escriba para buscar..."
                  className={fieldError("citizen_id") ? inputError : inputNormal}
                />
                <FieldError message={fieldError("citizen_id")} />
                {searchingSocios && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-zinc-400" />
                    Buscando...
                  </p>
                )}
                {socioResults.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-800">
                    {socioResults.map((socio) => (
                      <button
                        key={socio.id}
                        type="button"
                        onClick={() => handleSelectSocio(socio)}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-700"
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-700">
                          <svg className="h-3.5 w-3.5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                          </svg>
                        </div>
                        <div>
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                            {socio.nombre} {socio.apellidos}
                          </span>
                          <br />
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {socio.folio} | {socio.curp}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Section 5: Firma Digital */}
          <section className="space-y-4">
            <SectionHeader icon={<IconFirma />}>Firma digital</SectionHeader>
            <FirmaDigital onFirmaChange={setFirmaBase64} />
          </section>

          {/* Section 6: PDF placeholder */}
          <section className="space-y-4">
            <SectionHeader icon={<IconPdf />}>Contrato PDF</SectionHeader>
            <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center dark:border-zinc-700 dark:bg-zinc-800/50">
              <svg className="mx-auto h-8 w-8 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                La generación de PDF se habilitará próximamente
              </p>
            </div>
          </section>

          {/* Submit */}
          <div className="flex gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-700">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending} disabled={isPending}>
              Registrar contrato
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
