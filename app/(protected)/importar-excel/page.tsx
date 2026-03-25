"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import {
  previewImportacion,
  importarDesdeExcel,
  type CiudadanoImportar,
  type PreviewCiudadano,
  type ResultadoImportacion,
} from "./actions";

// ── Helpers de parseo ─────────────────────────────────────────────────────────

function normalizeHeader(h: unknown): string {
  return String(h ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

function findCol(headers: string[], candidates: string[]): string | null {
  for (const cand of candidates) {
    const found = headers.find((h) => h.includes(cand));
    if (found) return found;
  }
  return null;
}

function cellStr(row: Record<string, unknown>, col: string | null): string {
  if (!col) return "";
  const val = row[col];
  if (val === undefined || val === null) return "";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).trim();
}

function splitNombre(full: string): { nombre: string; apellidos: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { nombre: "", apellidos: "" };
  if (parts.length === 1) return { nombre: parts[0], apellidos: "" };
  if (parts.length === 2) return { nombre: parts[0], apellidos: parts[1] };
  // Mexican name heuristic: last 2 words = apellidos, rest = nombre
  const apellidos = parts.slice(-2).join(" ");
  const nombre = parts.slice(0, -2).join(" ");
  return { nombre, apellidos };
}

function parseExcelDate(raw: unknown): string {
  if (!raw) return "";
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  // Excel serial number
  if (typeof raw === "number") {
    const date = XLSX.SSF.parse_date_code(raw);
    if (date) {
      const y = date.y;
      const m = String(date.m).padStart(2, "0");
      const d = String(date.d).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  return String(raw).trim();
}

interface RawSocio {
  medidor: string;
  nombre: string;
  fechaNacimiento: string;
  direccion: string;
  rfc: string;
  ocupacion: string;
  estadoCivil: string;
  curp: string;
  telefono: string;
  email: string;
}

interface RawUsuario {
  medidor: string;
  direccion: string;
  titular: string;
}

function parseSocios(sheet: XLSX.WorkSheet): RawSocio[] {
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  if (!rows.length) return [];

  const headers = Object.keys(rows[0]).map(normalizeHeader);
  const origKeys = Object.keys(rows[0]);

  function key(cands: string[]): string | null {
    const idx = headers.findIndex((h) => cands.some((c) => h.includes(c)));
    return idx >= 0 ? origKeys[idx] : null;
  }

  const kMedidor = key(["medidor"]);
  const kNombre  = key(["nombre"]);
  const kFecha   = key(["fecha", "nacimiento"]);
  const kDir     = key(["direccion", "domicilio"]);
  const kRfc     = key(["rfc"]);
  const kOcup    = key(["ocupacion"]);
  const kEstCiv  = key(["estado_civil", "civil"]);
  const kCurp    = key(["curp"]);
  const kTel     = key(["telefono", "tel"]);
  const kEmail   = key(["correo", "email"]);

  return rows
    .map((r) => {
      const rn = Object.fromEntries(Object.entries(r).map(([k, v]) => [normalizeHeader(k), v])) as Record<string, unknown>;
      const orig = r;
      return {
        medidor:        cellStr(orig, kMedidor),
        nombre:         cellStr(orig, kNombre),
        fechaNacimiento: parseExcelDate(kFecha ? orig[kFecha] : ""),
        direccion:      cellStr(orig, kDir),
        rfc:            cellStr(orig, kRfc),
        ocupacion:      cellStr(orig, kOcup),
        estadoCivil:    cellStr(orig, kEstCiv),
        curp:           cellStr(orig, kCurp),
        telefono:       cellStr(orig, kTel),
        email:          cellStr(orig, kEmail),
      } as RawSocio;
      void rn;
    })
    .filter((r) => r.medidor);
}

function parseUsuarios(sheet: XLSX.WorkSheet): RawUsuario[] {
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  if (!rows.length) return [];

  const headers = Object.keys(rows[0]).map(normalizeHeader);
  const origKeys = Object.keys(rows[0]);

  function key(cands: string[]): string | null {
    const idx = headers.findIndex((h) => cands.some((c) => h.includes(c)));
    return idx >= 0 ? origKeys[idx] : null;
  }

  const kMedidor  = key(["medidor"]);
  const kDireccion = key(["direccion", "domicilio"]);
  const kTitular  = key(["titular", "nombre"]);

  return rows
    .map((r) => ({
      medidor:   cellStr(r, kMedidor),
      direccion: cellStr(r, kDireccion),
      titular:   cellStr(r, kTitular),
    }))
    .filter((r) => r.medidor);
}

function buildCiudadanos(
  socios: RawSocio[],
  usuarios: RawUsuario[]
): CiudadanoImportar[] {
  // Índices por medidor
  const socioByMedidor = new Map<string, RawSocio>(socios.map((s) => [s.medidor.trim(), s]));
  const usuarioByMedidor = new Map<string, RawUsuario>(usuarios.map((u) => [u.medidor.trim(), u]));

  // Todos los medidores únicos
  const allMedidores = new Set([
    ...socioByMedidor.keys(),
    ...usuarioByMedidor.keys(),
  ]);

  // Agrupar medidores por ciudadano (key = CURP normalizado, o nombre normalizado si no hay CURP)
  const grupos = new Map<
    string,
    { data: CiudadanoImportar; tomas: Set<string> }
  >();

  for (const med of allMedidores) {
    const socio   = socioByMedidor.get(med);
    const usuario = usuarioByMedidor.get(med);

    // Determinar nombre
    const nombreCompleto = socio?.nombre || usuario?.titular || "Sin nombre";
    const { nombre, apellidos } = splitNombre(nombreCompleto);
    const curp = (socio?.curp ?? "").toUpperCase().trim();

    // Key de agrupación
    const groupKey = curp || nombre.toLowerCase().replace(/\s+/g, "_");

    const direccion = socio?.direccion || usuario?.direccion || "";

    if (!grupos.has(groupKey)) {
      grupos.set(groupKey, {
        data: {
          nombre,
          apellidos,
          curp,
          fechaNacimiento: socio?.fechaNacimiento ?? "",
          domicilio: direccion,
          telefono: (socio?.telefono ?? "").replace(/\D/g, "").slice(0, 10),
          email: socio?.email ?? "",
          rfc: (socio?.rfc ?? "").replace("*", "").trim(),
          ocupacion: socio?.ocupacion ?? "",
          estadoCivil: socio?.estadoCivil ?? "",
          rolId: curp ? 3 : 6,
          tomas: [],
        },
        tomas: new Set(),
      });
    }

    const grupo = grupos.get(groupKey)!;
    if (!grupo.tomas.has(med)) {
      grupo.tomas.add(med);
      grupo.data.tomas.push({ medidor: med, direccion });
    }

    // Enriquecer datos si el socio tiene más info
    if (socio) {
      if (!grupo.data.curp && curp) grupo.data.curp = curp;
      if (!grupo.data.fechaNacimiento && socio.fechaNacimiento) grupo.data.fechaNacimiento = socio.fechaNacimiento;
      if (!grupo.data.domicilio && socio.direccion) grupo.data.domicilio = socio.direccion;
      if (!grupo.data.telefono && socio.telefono) grupo.data.telefono = socio.telefono.replace(/\D/g, "").slice(0, 10);
      if (!grupo.data.email && socio.email) grupo.data.email = socio.email;
      if (!grupo.data.rfc && socio.rfc) grupo.data.rfc = socio.rfc.replace("*", "").trim();
      if (!grupo.data.ocupacion && socio.ocupacion) grupo.data.ocupacion = socio.ocupacion;
      if (!grupo.data.estadoCivil && socio.estadoCivil) grupo.data.estadoCivil = socio.estadoCivil;
      // Actualizar rol si ahora tiene CURP
      if (curp) grupo.data.rolId = 3;
    }
  }

  return Array.from(grupos.values()).map((g) => g.data);
}

// ── Component ─────────────────────────────────────────────────────────────────

type Etapa = "upload" | "preview" | "importing" | "resultado";

export default function ImportarExcelPage() {
  const [etapa, setEtapa]             = useState<Etapa>("upload");
  const [ciudadanos, setCiudadanos]   = useState<CiudadanoImportar[]>([]);
  const [previews, setPreviews]       = useState<PreviewCiudadano[]>([]);
  const [resultado, setResultado]     = useState<ResultadoImportacion | null>(null);
  const [parseError, setParseError]   = useState<string | null>(null);
  const [fileName, setFileName]       = useState<string | null>(null);
  const [progreso, setProgreso]       = useState(0);
  const [procesandoNombre, setProcesandoNombre] = useState("");
  const [importCount, setImportCount] = useState(0);
  const [, startTransition]           = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    setParseError(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array", cellDates: true });
        const hojasSocios   = wb.SheetNames.find(n => n.toUpperCase().includes("SOCIO"));
        const hojasUsuarios = wb.SheetNames.find(n => n.toUpperCase().includes("USUARIO"));
        if (!hojasSocios && !hojasUsuarios) {
          setParseError(`No se encontraron hojas "SOCIOS"/"USUARIOS". Encontradas: ${wb.SheetNames.join(", ")}`);
          return;
        }
        const rawSocios   = hojasSocios   ? parseSocios(wb.Sheets[hojasSocios])      : [];
        const rawUsuarios = hojasUsuarios ? parseUsuarios(wb.Sheets[hojasUsuarios!]) : [];
        if (!rawSocios.length && !rawUsuarios.length) {
          setParseError("Las hojas están vacías o no tienen el formato esperado.");
          return;
        }
        const built = buildCiudadanos(rawSocios, rawUsuarios);
        setCiudadanos(built);
        startTransition(async () => {
          const { previews: pv } = await previewImportacion(built);
          setPreviews(pv);
          setEtapa("preview");
        });
      } catch (err) {
        setParseError(`Error al leer: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    reader.readAsArrayBuffer(file);
  }, [startTransition]);

  function onDrop(e: React.DragEvent) { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }
  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) { const f = e.target.files?.[0]; if (f) handleFile(f); }

  async function handleImportar() {
    const nuevos = ciudadanos.filter((_, i) => !previews[i]?.yaExiste);
    if (!nuevos.length) return;

    setEtapa("importing");
    setProgreso(0);
    setImportCount(0);

    const CHUNK = 3;
    const chunks: CiudadanoImportar[][] = [];
    for (let i = 0; i < nuevos.length; i += CHUNK) chunks.push(nuevos.slice(i, i + CHUNK));

    const allDetalles: ResultadoImportacion["detalles"] = [];
    let importados = 0;
    let errores = 0;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      setProcesandoNombre(`${chunk[0].nombre} ${chunk[0].apellidos}`);
      const r = await importarDesdeExcel(chunk);
      allDetalles.push(...r.detalles);
      importados += r.importados;
      errores += r.errores;
      setImportCount(importados);
      setProgreso(Math.round(((i + 1) / chunks.length) * 100));
    }

    setResultado({ success: true, total: nuevos.length, importados, omitidos: 0, errores, detalles: allDetalles });
    setEtapa("resultado");
  }

  function reiniciar() {
    setEtapa("upload"); setCiudadanos([]); setPreviews([]);
    setResultado(null); setParseError(null); setFileName(null);
    setProgreso(0); setImportCount(0);
    if (inputRef.current) inputRef.current.value = "";
  }

  const nuevosCount = previews.filter(p => !p.yaExiste).length;

  return (
    <>
      {/* Header */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117] sticky top-0 z-30 transition-colors shrink-0">
        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">upload_file</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Herramientas</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">Importar desde Excel</h2>
        </div>
      </header>

      <div className="flex-1 p-4 sm:p-6 md:p-8 max-w-4xl mx-auto w-full space-y-5">

        {/* Stepper */}
        <div className="flex items-center gap-0 text-xs font-medium">
          {(["upload", "preview", "importing", "resultado"] as Etapa[]).map((e, i) => {
            if (e === "importing" && etapa !== "importing") return null;
            const labels: Record<Etapa, string> = { upload: "1. Archivo", preview: "2. Vista previa", importing: "3. Importando...", resultado: "3. Resultado" };
            const current = etapa === e;
            const done = ["upload", "preview", "importing", "resultado"].indexOf(etapa) > ["upload", "preview", "importing", "resultado"].indexOf(e);
            return (
              <div key={e} className="flex items-center">
                {i > 0 && <div className={`h-px w-6 ${done || current ? "bg-[var(--color-primary)]" : "bg-slate-200 dark:bg-white/[0.10]"}`} />}
                <span className={`px-3 py-1 rounded-full text-[11px] transition-colors
                  ${current ? "bg-[var(--color-primary)] text-white" : done ? "bg-[var(--color-primary)]/15 text-[var(--color-primary)] dark:text-cyan-400" : "bg-slate-100 dark:bg-white/[0.06] text-slate-400"}`}>
                  {labels[e]}
                </span>
              </div>
            );
          })}
        </div>

        {/* ── UPLOAD ── */}
        {etapa === "upload" && (
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.06]">
              <h3 className="font-semibold text-slate-800 dark:text-white mb-0.5">Cargar archivo Excel</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                El archivo necesita hojas llamadas <strong>SOCIOS</strong> y/o <strong>USUARIOS</strong>.
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div
                onDrop={onDrop} onDragOver={e => e.preventDefault()}
                onClick={() => inputRef.current?.click()}
                className="relative flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed
                  border-slate-200 dark:border-white/[0.12]
                  bg-gradient-to-b from-slate-50 to-white dark:from-white/[0.02] dark:to-transparent
                  hover:border-[var(--color-primary)] hover:from-blue-50/50 dark:hover:from-[var(--color-primary)]/5
                  transition-all duration-200 cursor-pointer min-h-[200px] p-10"
              >
                <input ref={inputRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={onInputChange} />
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white dark:bg-white/[0.06] shadow-sm border border-slate-200 dark:border-white/10">
                  <span className="material-symbols-outlined text-[32px] text-[var(--color-primary)]">table_view</span>
                </div>
                <div className="text-center">
                  {fileName ? (
                    <p className="text-sm font-semibold text-[var(--color-primary)]">{fileName}</p>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Arrastra el archivo aquí</p>
                      <p className="text-xs text-slate-400 mt-1">o haz clic para seleccionar · .xlsx / .xls</p>
                    </>
                  )}
                </div>
              </div>

              {parseError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3">
                  <span className="material-symbols-outlined text-[16px] text-red-500 shrink-0 mt-0.5">error</span>
                  <p className="text-sm text-red-700 dark:text-red-400">{parseError}</p>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { title: "Hoja SOCIOS", cols: ["# MEDIDOR", "NOMBRE", "FECHA DE NACIMIENTO", "DIRECCION", "RFC*", "OCUPACION", "ESTADO CIVIL", "CURP", "TELEFONO", "CORREO ELECTRONICO"] },
                  { title: "Hoja USUARIOS", cols: ["# MEDIDOR", "DIRECCIÓN", "TITULAR"] },
                ].map(s => (
                  <div key={s.title} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-4">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">{s.title}</p>
                    <div className="flex flex-wrap gap-1">
                      {s.cols.map(c => (
                        <span key={c} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] text-[10px] font-mono text-slate-600 dark:text-slate-400">{c}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── PREVIEW ── */}
        {etapa === "preview" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Total detectados", value: previews.length, icon: "group", color: "blue" },
                { label: "Nuevos a importar", value: nuevosCount, icon: "person_add", color: "emerald" },
                { label: "Ya registrados", value: previews.filter(p => p.yaExiste).length, icon: "person_check", color: "amber" },
                { label: "Tomas de agua", value: previews.reduce((a, p) => a + p.tomas.length, 0), icon: "water_drop", color: "cyan" },
              ].map(s => (
                <div key={s.label} className="glass-panel rounded-xl p-4 text-center">
                  <span className={`material-symbols-outlined text-[22px] mb-1
                    ${s.color === "blue" ? "text-blue-500" : s.color === "emerald" ? "text-emerald-500" : s.color === "amber" ? "text-amber-500" : "text-cyan-500"}`}>
                    {s.icon}
                  </span>
                  <p className="text-2xl font-bold text-slate-800 dark:text-white">{s.value}</p>
                  <p className="text-[10px] text-slate-400 uppercase tracking-wide mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>

            <div className="glass-panel rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--panel-border)]">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Ciudadanos detectados</p>
              </div>
              <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                <table className="w-full text-sm min-w-[560px]">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-[#131c2e]">
                    <tr>
                      {["Nombre", "CURP", "Tomas", "Rol", "Estado"].map(h => (
                        <th key={h} className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-left">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previews.map((p, i) => (
                      <tr key={i} className="border-t border-[var(--panel-border)] hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                          {p.nombre} {p.apellidos}
                          {p.medidoresExistentes.length > 0 && (
                            <p className="text-[10px] text-amber-500">{p.medidoresExistentes.length} medidor(es) ya registrado(s)</p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{p.curp || "—"}</td>
                        <td className="px-4 py-2.5 text-center text-slate-600 dark:text-slate-300">{p.tomas.length}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold
                            ${p.rolId === 3 ? "bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400" : "bg-slate-100 dark:bg-white/[0.08] text-slate-500"}`}>
                            {p.rolId === 3 ? "Socio" : "Usuario del Pozo"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold
                            ${p.yaExiste ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                            <span className="material-symbols-outlined text-[12px]">{p.yaExiste ? "person_check" : "person_add"}</span>
                            {p.yaExiste ? `Ya existe (${p.folio})` : "Nuevo"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex gap-3 justify-end">
              <button onClick={reiniciar}
                className="h-9 px-4 rounded-lg text-sm border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors">
                Otro archivo
              </button>
              <Button onClick={handleImportar} disabled={nuevosCount === 0}>
                Importar {nuevosCount} ciudadano{nuevosCount !== 1 ? "s" : ""}
              </Button>
            </div>
          </div>
        )}

        {/* ── IMPORTING (progress) ── */}
        {etapa === "importing" && (
          <div className="glass-panel rounded-2xl p-8 flex flex-col items-center gap-6 text-center">
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl
              bg-gradient-to-br from-[#0A4F6F] to-[#1592AB] shadow-xl shadow-cyan-500/20">
              <span className="material-symbols-outlined text-[36px] text-white animate-pulse">upload_file</span>
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">Importando datos...</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {procesandoNombre ? `Procesando: ${procesandoNombre}` : "Iniciando importación..."}
              </p>
            </div>

            {/* Progress bar */}
            <div className="w-full max-w-md space-y-2">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{importCount} importados</span>
                <span className="font-bold text-[var(--color-primary)]">{progreso}%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-200 dark:bg-white/[0.10] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0A4F6F] to-[#1592AB] transition-all duration-500"
                  style={{ width: `${progreso}%` }}
                />
              </div>
              <p className="text-xs text-slate-400">No cierres esta ventana</p>
            </div>
          </div>
        )}

        {/* ── RESULTADO ── */}
        {etapa === "resultado" && resultado && (
          <div className="space-y-4">
            <div className="glass-panel rounded-2xl p-6">
              <div className="flex items-center gap-4 mb-5">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl
                  ${resultado.errores === 0 ? "bg-emerald-100 dark:bg-emerald-500/15" : "bg-amber-100 dark:bg-amber-500/15"}`}>
                  <span className={`material-symbols-outlined text-[24px]
                    ${resultado.errores === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {resultado.errores === 0 ? "check_circle" : "warning"}
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white">Importación completada</h3>
                  <p className="text-sm text-slate-500">{resultado.importados} de {resultado.total} ciudadanos importados exitosamente</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  { label: "Importados",  value: resultado.importados, color: "emerald" },
                  { label: "Con errores", value: resultado.errores,    color: "red"     },
                  { label: "Omitidos",    value: resultado.omitidos,   color: "slate"   },
                ].map(s => (
                  <div key={s.label} className="rounded-xl bg-slate-50 dark:bg-white/[0.04] p-4">
                    <p className={`text-3xl font-bold
                      ${s.color === "emerald" ? "text-emerald-600 dark:text-emerald-400" : s.color === "red" ? "text-red-500" : "text-slate-500"}`}>
                      {s.value}
                    </p>
                    <p className="text-[10px] text-slate-400 uppercase tracking-wide mt-1">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--panel-border)]">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Detalle de importación</p>
              </div>
              {resultado.errores > 0 && (
              <div className="px-4 py-3 border-b border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-500/5">
                <p className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">
                  {resultado.errores} registro(s) con error — revisa los detalles abajo
                </p>
                <p className="text-xs text-red-600/80 dark:text-red-400/70">
                  Los errores más comunes son: email duplicado en una importación previa o medidor ya registrado. Puedes volver a importar solo los que fallaron.
                </p>
              </div>
            )}
            <div className="overflow-y-auto max-h-[320px]">
                {resultado.detalles.map((d, i) => (
                  <div key={i} className={`px-4 py-2.5 border-b border-[var(--panel-border)] last:border-0 text-sm
                    ${d.estado === "error" ? "bg-red-50/60 dark:bg-red-500/5" : ""}`}>
                    <div className="flex items-center gap-3">
                      <span className={`material-symbols-outlined text-[15px] shrink-0
                        ${d.estado === "importado" ? "text-emerald-500" : d.estado === "error" ? "text-red-500" : "text-slate-400"}`}>
                        {d.estado === "importado" ? "check_circle" : d.estado === "error" ? "cancel" : "skip_next"}
                      </span>
                      <span className="flex-1 text-slate-700 dark:text-slate-300">{d.ciudadano}</span>
                      {d.folio && <span className="font-mono text-xs text-slate-400">{d.folio}</span>}
                      {d.tomas_ok != null && <span className="text-xs text-slate-400">{d.tomas_ok} toma(s)</span>}
                    </div>
                    {d.razon && (
                      <p className="mt-1 ml-6 text-xs text-red-500 dark:text-red-400 break-words">{d.razon}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={reiniciar}>Importar otro archivo</Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
