"use client";

import { useActionState, useState } from "react";
import { registrarSocio } from "./actions";

const inputClass =
  "w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm text-black outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";

const labelClass = "mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300";

interface FormState {
  success: boolean;
  error?: string;
  folio?: string;
}

async function submitAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const result = await registrarSocio(formData);
  return result;
}

export function RegistroForm({ folioInicial }: { folioInicial: string }) {
  const [state, formAction, isPending] = useActionState(submitAction, {
    success: false,
  });
  const [huellaStatus, setHuellaStatus] = useState<
    "idle" | "waiting" | "scanned"
  >("idle");
  const [huellaHash, setHuellaHash] = useState("");

  if (state.success) {
    return (
      <div className="rounded-lg border border-green-300 bg-green-50 p-8 text-center dark:border-green-800 dark:bg-green-950">
        <h2 className="mb-2 text-xl font-semibold text-green-800 dark:text-green-200">
          Socio registrado exitosamente
        </h2>
        <p className="text-green-700 dark:text-green-300">
          Folio asignado: <span className="font-bold">{state.folio}</span>
        </p>
        <a
          href="/registro-socios"
          className="mt-6 inline-block rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Registrar otro socio
        </a>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      {state.error && (
        <div className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {state.error}
        </div>
      )}

      {/* Folio */}
      <div>
        <label className={labelClass}>Folio</label>
        <input
          type="text"
          name="folio"
          value={folioInicial}
          readOnly
          className={`${inputClass} bg-zinc-100 dark:bg-zinc-800`}
        />
      </div>

      {/* Nombre y Apellidos */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="nombre" className={labelClass}>
            Nombre *
          </label>
          <input
            type="text"
            id="nombre"
            name="nombre"
            required
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="apellidos" className={labelClass}>
            Apellidos *
          </label>
          <input
            type="text"
            id="apellidos"
            name="apellidos"
            required
            className={inputClass}
          />
        </div>
      </div>

      {/* CURP */}
      <div>
        <label htmlFor="curp" className={labelClass}>
          CURP *
        </label>
        <input
          type="text"
          id="curp"
          name="curp"
          required
          maxLength={18}
          className={inputClass}
        />
      </div>

      {/* Fecha de nacimiento */}
      <div>
        <label htmlFor="fecha_nacimiento" className={labelClass}>
          Fecha de nacimiento *
        </label>
        <input
          type="date"
          id="fecha_nacimiento"
          name="fecha_nacimiento"
          required
          className={inputClass}
        />
      </div>

      {/* Domicilio */}
      <div>
        <label htmlFor="domicilio" className={labelClass}>
          Domicilio *
        </label>
        <input
          type="text"
          id="domicilio"
          name="domicilio"
          required
          className={inputClass}
        />
      </div>

      {/* Telefono y Email */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="telefono" className={labelClass}>
            Telefono *
          </label>
          <input
            type="tel"
            id="telefono"
            name="telefono"
            required
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="email" className={labelClass}>
            Email
          </label>
          <input
            type="email"
            id="email"
            name="email"
            className={inputClass}
          />
        </div>
      </div>

      {/* RFC */}
      <div>
        <label htmlFor="rfc" className={labelClass}>
          RFC
        </label>
        <input
          type="text"
          id="rfc"
          name="rfc"
          maxLength={13}
          className={inputClass}
        />
      </div>

      {/* Documentos */}
      <fieldset className="space-y-4 rounded border border-zinc-200 p-4 dark:border-zinc-700">
        <legend className="px-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Documentos
        </legend>

        <div>
          <label htmlFor="acta_nacimiento" className={labelClass}>
            Acta de nacimiento (PDF/imagen)
          </label>
          <input
            type="file"
            id="acta_nacimiento"
            name="acta_nacimiento"
            accept=".pdf,.jpg,.jpeg,.png"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="ine" className={labelClass}>
            INE (PDF/imagen)
          </label>
          <input
            type="file"
            id="ine"
            name="ine"
            accept=".pdf,.jpg,.jpeg,.png"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="documento_curp" className={labelClass}>
            Documento CURP (PDF/imagen)
          </label>
          <input
            type="file"
            id="documento_curp"
            name="documento_curp"
            accept=".pdf,.jpg,.jpeg,.png"
            className={inputClass}
          />
        </div>
      </fieldset>

      {/* Huella dactilar (opcional) */}
      <div>
        <label className={labelClass}>Huella dactilar (opcional)</label>
        <input type="hidden" name="huella_hash" value={huellaHash} />
        {huellaStatus === "idle" && (
          <button
            type="button"
            onClick={() => {
              setHuellaStatus("waiting");
              // TODO: Integrar SDK del scanner real aquí.
              // Por ahora simula la espera del dispositivo.
              // Cuando el SDK capture la huella, llamar:
              //   setHuellaHash(hashDelScanner);
              //   setHuellaStatus("scanned");
            }}
            className="rounded border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Conectar dispositivo de huella
          </button>
        )}
        {huellaStatus === "waiting" && (
          <div className="flex items-center gap-2 rounded border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
            <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-amber-500" />
            Esperando dispositivo... Coloque el dedo en el scanner
          </div>
        )}
        {huellaStatus === "scanned" && (
          <div className="flex items-center gap-2 rounded border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-700 dark:border-green-700 dark:bg-green-950 dark:text-green-300">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            Huella escaneada correctamente
          </div>
        )}
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Registrando..." : "Registrar socio"}
      </button>
    </form>
  );
}
