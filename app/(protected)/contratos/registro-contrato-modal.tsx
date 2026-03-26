"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { DocumentUpload } from "@/components/document-upload";
import LocationMap from "@/app/(protected)/registro-socios/location-map";
import FirmaDigital from "./firma-digital";
import {
  buscarSocios,
  registrarContrato,
  obtenerSiguienteContratoParaSocio,
  type SocioBusqueda,
  type ContratoResult,
} from "./actions";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader } from "@/components/ui/modal";
import { SectionDivider } from "@/components/ui/section-divider";
import { Alert } from "@/components/ui/alert";

interface RegistroContratoModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

// ── Helpers ──

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-500">{message}</p>;
}

const inputBase =
  "flex h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm " +
  "placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 " +
  "disabled:cursor-not-allowed disabled:opacity-50 " +
  "dark:bg-[var(--panel-bg)] dark:placeholder:text-slate-500";
const inputNormal =
  `${inputBase} border-slate-200 focus-visible:border-cyan-400 focus-visible:ring-cyan-400/30 dark:border-white/10 text-slate-800 dark:text-slate-200`;
const inputError =
  `${inputBase} border-red-400 focus-visible:ring-red-500/30 text-slate-800 dark:text-slate-200`;
const inputReadonly =
  `${inputBase} border-slate-200 bg-slate-50 cursor-not-allowed dark:border-white/10 dark:bg-white/[0.02] text-slate-500 dark:text-slate-400`;

export default function RegistroContratoModal({
  open,
  onClose,
  onSuccess,
}: RegistroContratoModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const geocodeDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ContratoResult | null>(null);
  const [numeroContrato, setNumeroContrato] = useState("");
  const [generandoNumero, setGenerandoNumero] = useState(false);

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
  const [geocoding, setGeocoding] = useState(false);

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
    // Generar número de contrato con las iniciales del socio seleccionado
    setGenerandoNumero(true);
    obtenerSiguienteContratoParaSocio(socio.nombre, socio.apellidos).then((num) => {
      setNumeroContrato(num);
      setGenerandoNumero(false);
    });
  }, []);

  const handleLocationSelect = useCallback((lat: number, lng: number) => {
    setCoords({ lat, lng });
  }, []);

  const SUFIJO_DOMICILIO = ", Cazadero, San Juan del Río, Qro. 76838";

  const handleCalleChange = useCallback((value: string) => {
    setAddress(value);
    setClientErrors((prev) => {
      const next = { ...prev };
      if (value.length > 0 && value.trim().length < 5) {
        next.direccion_suministro = "La dirección debe tener al menos 5 caracteres.";
      } else {
        delete next.direccion_suministro;
      }
      return next;
    });
    if (geocodeDebounce.current) clearTimeout(geocodeDebounce.current);
    if (value.trim().length < 3) return;
    geocodeDebounce.current = setTimeout(() => {
      if (typeof window === "undefined" || !window.google) return;
      setGeocoding(true);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ address: value.trim() + SUFIJO_DOMICILIO }, (results, status) => {
        setGeocoding(false);
        if (status === "OK" && results && results[0]) {
          const loc = results[0].geometry.location;
          const pos = { lat: loc.lat(), lng: loc.lng() };
          setMapPosition(pos);
          setCoords(pos);
        }
      });
    }, 700);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddressBlur = useCallback(() => {
    if (!address || address.trim().length < 5) return;
    if (typeof window === "undefined" || !window.google) return;
    const geocoder = new window.google.maps.Geocoder();
    geocoder.geocode({ address: address.trim() + SUFIJO_DOMICILIO }, (results, status) => {
      if (status === "OK" && results && results[0]) {
        const loc = results[0].geometry.location;
        const pos = { lat: loc.lat(), lng: loc.lng() };
        setMapPosition(pos);
        setCoords(pos);
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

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
      formData.set("lectura_inicial", lecturaInicial || "0");

      startTransition(async () => {
        const res = await registrarContrato(formData);
        if (res.success) {
          notify.created(`Contrato ${res.numero_contrato}`);
          onSuccess();
          onClose();
        } else {
          setResult(res);
        }
      });
    },
    [selectedSocio, coords, firmaBase64, onSuccess, address, lecturaInicial]
  );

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
      setNumeroContrato("");
      setGenerandoNumero(false);
    }
  }, [open]);

  if (!open) return null;

  const fieldError = (field: string) =>
    clientErrors[field] || result?.fieldErrors?.[field]?.[0];

  return (
    <ModalBackdrop>
      <ModalPanel size="2xl">
        <ModalAccentBar />
        <ModalHeader
          icon="description"
          title="Nuevo Contrato"
          subtitle={numeroContrato ? `N° ${numeroContrato}` : "Seleccione un socio para asignar número"}
          onClose={onClose}
          disabled={isPending}
        />

        {/* Error message */}
        {result?.error && (
          <div className="mx-6 mt-4">
            <Alert variant="error">{result.error}</Alert>
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit} className="px-6 pt-5 pb-0 space-y-6">
          {/* Section 1: Datos del Contrato */}
          <section className="space-y-4">
            <SectionDivider icon="description" label="Datos del contrato" />

            {/* Socio — va primero porque el número de contrato depende del socio */}
            {selectedSocio ? (
              <div className="flex items-center justify-between rounded-xl border border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-950/20 p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/50">
                    <svg className="h-4 w-4 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {selectedSocio.nombre} {selectedSocio.apellidos}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Folio: {selectedSocio.folio} | CURP: {selectedSocio.curp}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setSelectedSocio(null); setNumeroContrato(""); }}
                  className="text-xs font-medium text-red-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <div className="relative">
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Buscar socio (nombre, apellidos, CURP o folio) <span className="text-red-500">*</span>
                </label>
                <input
                  value={socioQuery}
                  onChange={(e) => handleSocioSearch(e.target.value)}
                  placeholder="Escriba para buscar..."
                  className={fieldError("citizen_id") ? inputError : inputNormal}
                />
                <FieldError message={fieldError("citizen_id")} />
                {searchingSocios && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-slate-400" />
                    Buscando...
                  </p>
                )}
                {socioResults.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131c2e] shadow-xl">
                    {socioResults.map((socio) => (
                      <button
                        key={socio.id}
                        type="button"
                        onClick={() => handleSelectSocio(socio)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-white/[0.08]">
                          <svg className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                          </svg>
                        </div>
                        <div>
                          <span className="text-sm font-medium text-slate-900 dark:text-white">
                            {socio.nombre} {socio.apellidos}
                          </span>
                          <br />
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {socio.folio} | {socio.curp}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Número de contrato
              </label>
              <input
                name="numero_contrato"
                value={generandoNumero ? "Generando..." : (numeroContrato || "Se generará al seleccionar socio")}
                readOnly
                className={inputReadonly}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Calle y número <span className="text-red-500">*</span>
              </label>
              {/* Hidden input envía la dirección completa con el sufijo fijo */}
              <input type="hidden" name="direccion_suministro" value={address ? address.trim() + SUFIJO_DOMICILIO : ""} />
              <input
                value={address}
                onChange={(e) => handleCalleChange(e.target.value)}
                onBlur={handleAddressBlur}
                placeholder="Ej. Los Basurto #6"
                className={fieldError("direccion_suministro") ? inputError : inputNormal}
              />
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="material-symbols-outlined text-[14px] text-cyan-500">add_location</span>
                <span>
                  {address.trim() ? (
                    <><span className="font-medium text-slate-700 dark:text-slate-300">{address.trim()}</span>{SUFIJO_DOMICILIO}</>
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
              <FieldError message={fieldError("direccion_suministro")} />
            </div>
          </section>

          {/* Section 2: Ubicación */}
          <section className="space-y-4">
            <SectionDivider icon="location_on" label="Ubicación en mapa" />
            <LocationMap
              onLocationSelect={handleLocationSelect}
              externalPosition={mapPosition}
            />
            {coords && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/20 px-3 py-2">
                <svg className="h-4 w-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Coordenadas: <span className="font-mono font-medium">{coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}</span>
                </p>
              </div>
            )}
          </section>

          {/* Section 3: Medidor */}
          <section className="space-y-4">
            <SectionDivider icon="speed" label="Vinculación de medidor" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Número de serie <span className="text-red-500">*</span>
                </label>
                <input
                  name="numero_serie"
                  placeholder="Ej: MED-12345"
                  onChange={(e) => validateNumeroSerie(e.target.value)}
                  className={fieldError("numero_serie") ? inputError : inputNormal}
                />
                <p className="mt-1 text-xs text-slate-400">Solo letras, números y guiones</p>
                <FieldError message={fieldError("numero_serie")} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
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
                <p className="mt-1 text-xs text-slate-400">Solo números (decimales permitidos)</p>
              </div>
            </div>
            <DocumentUpload
              name="foto_medidor"
              label="Foto del medidor"
              accept=".jpg,.jpeg,.png"
            />
          </section>

          {/* Section 5: Firma Digital */}
          <section className="space-y-4">
            <SectionDivider icon="draw" label="Firma digital" />
            <FirmaDigital onFirmaChange={setFirmaBase64} />
          </section>

          {/* Section 6: PDF */}
          <section className="space-y-4">
            <SectionDivider icon="picture_as_pdf" label="Contrato PDF" />
            <div className="rounded-xl border border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-950/20 p-4 flex items-start gap-3">
              <svg className="h-5 w-5 text-blue-500 dark:text-blue-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
              </svg>
              <p className="text-sm text-blue-700 dark:text-blue-300">
                Una vez registrado el contrato, podrás generar e imprimir el PDF desde la tabla de contratos usando el botón <strong>Ver / PDF</strong>. También podrás cargar el PDF firmado por el socio desde ahí.
              </p>
            </div>
          </section>

          {/* Submit */}
          <div className="flex items-center gap-3 -mx-6 mt-6 rounded-b-2xl border-t border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] px-6 py-4">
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
      </ModalPanel>
    </ModalBackdrop>
  );
}
