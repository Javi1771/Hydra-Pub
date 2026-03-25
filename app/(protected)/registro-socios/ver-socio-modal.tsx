"use client";

import { useMemo, useRef, useState } from "react";
import { ModalBackdrop, ModalPanel } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import {
  actualizarDocumentoSocio,
  actualizarLecturaInicialMedidor,
  actualizarDatosCiudadano,
  verificarYActualizarRol,
  verificarCurp,
  verificarRfc,
  verificarEmail,
} from "./actions";
import { editarSocioSchema } from "./schema";
import type { SocioDetalle, ContratoMedidorDetalle } from "./actions";

// ─── Types ────────────────────────────────────────────────────────────────────
type TipoDoc = "acta_nacimiento" | "ine" | "documento_curp";
type SeccionActiva = "personal" | "documentos" | "tomas" | null;
type FieldErrors = Partial<Record<string, string>>;

interface PersonalData {
  nombre: string; apellidos: string; curp: string; fecha_nacimiento: string;
  domicilio: string; telefono: string; email: string;
  rfc: string; ocupacion: string; estado_civil: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const DOC_META: Record<TipoDoc, { label: string; icon: string; accentText: string; iconBg: string }> = {
  acta_nacimiento: {
    label: "Acta de Nacimiento",
    icon: "article",
    accentText: "text-sky-600 dark:text-sky-400",
    iconBg: "bg-sky-100 dark:bg-sky-500/15 ring-sky-300/60 dark:ring-sky-500/25",
  },
  ine: {
    label: "INE / Identificación",
    icon: "badge",
    accentText: "text-violet-600 dark:text-violet-400",
    iconBg: "bg-violet-100 dark:bg-violet-500/15 ring-violet-300/60 dark:ring-violet-500/25",
  },
  documento_curp: {
    label: "CURP (documento)",
    icon: "fingerprint",
    accentText: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-100 dark:bg-emerald-500/15 ring-emerald-300/60 dark:ring-emerald-500/25",
  },
};

const ESTADOS_CIVIL = ["Soltero/a", "Casado/a", "Divorciado/a", "Viudo/a", "Unión libre"];

// ─── SVG Progress Ring ────────────────────────────────────────────────────────
function ProgressRing({ pct, done, total }: { pct: number; done: number; total: number }) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  const color = pct >= 100 ? "#10b981" : pct >= 60 ? "#f59e0b" : "#3b82f6";

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: 80, height: 80 }}>
      {/* Ambient glow */}
      <div
        className="absolute inset-1 rounded-full blur-xl opacity-25 transition-all duration-700"
        style={{ background: color }}
      />
      <svg width="80" height="80" viewBox="0 0 80 80" className="relative">
        {/* Track */}
        <circle cx="40" cy="40" r={r} fill="none"
          stroke="currentColor" strokeWidth="5.5"
          className="text-slate-200 dark:text-white/[0.08]" />
        {/* Progress */}
        <circle cx="40" cy="40" r={r} fill="none"
          stroke={color} strokeWidth="5.5"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 40 40)"
          style={{ transition: "stroke-dashoffset 0.7s cubic-bezier(.4,0,.2,1), stroke 0.5s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[14px] font-black leading-none tabular-nums" style={{ color }}>
          {pct}%
        </span>
        <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 tracking-widest uppercase mt-0.5">
          {done}/{total}
        </span>
      </div>
    </div>
  );
}

// ─── Section Accordion Header ─────────────────────────────────────────────────
type SectionAccent = "cyan" | "amber" | "sky";

const ACCENT_MAP: Record<SectionAccent, { bar: string; icon: string; iconText: string; badge: string }> = {
  cyan:  { bar: "bg-[var(--color-primary)]", icon: "bg-cyan-100 dark:bg-cyan-500/15", iconText: "text-cyan-600 dark:text-cyan-400", badge: "bg-cyan-100 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-400" },
  amber: { bar: "bg-amber-400", icon: "bg-amber-100 dark:bg-amber-500/15", iconText: "text-amber-600 dark:text-amber-400", badge: "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  sky:   { bar: "bg-sky-400", icon: "bg-sky-100 dark:bg-sky-500/15", iconText: "text-sky-600 dark:text-sky-400", badge: "bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400" },
};

function SectionHeader({
  icon, title, done, total, accent, active, onToggle,
}: {
  icon: string; title: string; done: number; total: number;
  accent: SectionAccent; active: boolean; onToggle: () => void;
}) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const completo = done === total;
  const ac = ACCENT_MAP[accent];

  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left
        hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors group"
    >
      {/* Icon chip */}
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 transition-all
        ${completo
          ? "bg-emerald-100 dark:bg-emerald-500/15 ring-emerald-300/60 dark:ring-emerald-500/25"
          : `${ac.icon} ring-slate-200 dark:ring-white/[0.08]`
        }`}>
        <span className={`material-symbols-outlined text-[18px]
          ${completo ? "text-emerald-600 dark:text-emerald-400" : ac.iconText}`}>
          {completo ? "check_circle" : icon}
        </span>
      </div>

      {/* Title + mini progress */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1.5">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-none">{title}</p>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none
            ${completo ? "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : ac.badge}`}>
            {done}/{total}
          </span>
        </div>
        {/* Mini progress bar */}
        <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${completo ? "bg-emerald-500" : ac.bar}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Chevron */}
      <span className={`material-symbols-outlined text-[20px] text-slate-400 transition-transform duration-200
        ${active ? "rotate-180" : ""}`}>
        expand_more
      </span>
    </button>
  );
}

// ─── Field helpers (defined at module level to avoid "component created during render") ──
function FieldErr({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-red-500 dark:text-red-400 font-medium">
      <span className="material-symbols-outlined text-[12px]">error</span>
      {error}
    </p>
  );
}

type UniqueStatus = "idle" | "checking" | "valid" | "duplicate" | "error";

function UniqueMsg({ k, status, msg }: { k: string; status: UniqueStatus; msg: string }) {
  if (status === "checking") return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-slate-400" />
      Verificando disponibilidad...
    </p>
  );
  if (status === "duplicate") return (
    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-red-500 dark:text-red-400 font-medium">
      <span className="material-symbols-outlined text-[12px]">error</span>
      {msg}
    </p>
  );
  if (status === "valid") return (
    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
      <span className="material-symbols-outlined text-[12px]">check_circle</span>
      {msg}
    </p>
  );
  if (status === "error") return (
    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
      <span className="material-symbols-outlined text-[12px]">warning</span>
      {msg}
    </p>
  );
  return null;
}

function ViewField({ val, label, icon, mono }: { val: string; label: string; icon: string; mono?: boolean }) {
  return (
    <div className={`flex items-start gap-2.5 p-3 rounded-xl border transition-all
      ${val
        ? "bg-white dark:bg-white/[0.03] border-slate-100 dark:border-white/[0.06] hover:border-slate-200 dark:hover:border-white/[0.10]"
        : "bg-slate-50/40 dark:bg-white/[0.015] border-dashed border-slate-200/80 dark:border-white/[0.05]"
      }`}>
      <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg
        ${val
          ? "bg-[var(--color-primary)]/10 dark:bg-cyan-500/10"
          : "bg-slate-100 dark:bg-white/[0.04]"
        }`}>
        <span className={`material-symbols-outlined text-[14px]
          ${val ? "text-[var(--color-primary)] dark:text-cyan-400" : "text-slate-300 dark:text-slate-600"}`}>
          {icon}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[9.5px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 leading-none mb-1">
          {label}
        </p>
        {val
          ? <p className={`text-sm text-slate-800 dark:text-slate-100 break-words leading-snug
              ${mono ? "font-mono text-xs tracking-wide" : "font-medium"}`}>{val}</p>
          : <p className="text-xs text-slate-300 dark:text-slate-600 italic">Sin completar</p>
        }
      </div>
    </div>
  );
}

// ─── Personal Section ─────────────────────────────────────────────────────────
function PersonalSection({
  data, onSave, saving, error: saveError,
}: {
  data: PersonalData;
  onSave: (d: PersonalData) => Promise<void>;
  saving: boolean;
  error: string | null;
}) {
  const [form, setForm]               = useState<PersonalData>(data);
  const [editing, setEditing]         = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [curpStatus, setCurpStatus]   = useState<UniqueStatus>("idle");
  const [curpMsg, setCurpMsg]         = useState("");
  const [rfcStatus, setRfcStatus]     = useState<UniqueStatus>("idle");
  const [rfcMsg, setRfcMsg]           = useState("");
  const [emailStatus, setEmailStatus] = useState<UniqueStatus>("idle");
  const [emailMsg, setEmailMsg]       = useState("");

  const set = (key: keyof PersonalData) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm(f => ({ ...f, [key]: e.target.value }));
      if (fieldErrors[key]) setFieldErrors(fe => { const n = { ...fe }; delete n[key]; return n; });
      // Reset uniqueness status when field changes
      if (key === "curp")  { setCurpStatus("idle");  setCurpMsg(""); }
      if (key === "rfc")   { setRfcStatus("idle");   setRfcMsg(""); }
      if (key === "email") { setEmailStatus("idle"); setEmailMsg(""); }
    };

  async function handleCurpBlur() {
    const val = form.curp.trim().toUpperCase();
    if (!val || val === data.curp || val.length !== 18) return; // skip if unchanged or invalid length
    setCurpStatus("checking"); setCurpMsg("");
    const res = await verificarCurp(val);
    if (res.error)       { setCurpStatus("error");     setCurpMsg(res.error); }
    else if (res.existe) { setCurpStatus("duplicate"); setCurpMsg("Este CURP ya está registrado en otro socio."); }
    else                 { setCurpStatus("valid");     setCurpMsg("CURP disponible."); }
  }

  async function handleRfcBlur() {
    const val = form.rfc.trim().toUpperCase();
    if (!val || val === data.rfc || val.length < 12) return;
    setRfcStatus("checking"); setRfcMsg("");
    const res = await verificarRfc(val);
    if (res.error)       { setRfcStatus("error");     setRfcMsg(res.error); }
    else if (res.existe) { setRfcStatus("duplicate"); setRfcMsg("Este RFC ya está registrado en otro socio."); }
    else                 { setRfcStatus("valid");     setRfcMsg("RFC disponible."); }
  }

  async function handleEmailBlur() {
    const val = form.email.trim().toLowerCase();
    if (!val || val === data.email || !val.includes("@")) return;
    setEmailStatus("checking"); setEmailMsg("");
    const res = await verificarEmail(val);
    if (res.error)       { setEmailStatus("error");     setEmailMsg(res.error); }
    else if (res.existe) { setEmailStatus("duplicate"); setEmailMsg("Este correo ya está registrado en otro socio."); }
    else                 { setEmailStatus("valid");     setEmailMsg("Correo disponible."); }
  }

  async function handleSave() {
    // Block if any uniqueness check is pending or failed
    if (curpStatus === "duplicate" || rfcStatus === "duplicate" || emailStatus === "duplicate") {
      setFieldErrors(fe => ({
        ...fe,
        ...(curpStatus  === "duplicate" ? { curp:  curpMsg  } : {}),
        ...(rfcStatus   === "duplicate" ? { rfc:   rfcMsg   } : {}),
        ...(emailStatus === "duplicate" ? { email: emailMsg } : {}),
      }));
      return;
    }
    const parsed = editarSocioSchema.safeParse(form);
    if (!parsed.success) {
      const errs: FieldErrors = {};
      for (const [k, msgs] of Object.entries(parsed.error.flatten().fieldErrors)) {
        errs[k] = (msgs as string[])[0];
      }
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    await onSave(form);
    setEditing(false);
  }

  const isDuplicate = (key: string) =>
    (key === "curp" && curpStatus === "duplicate") ||
    (key === "rfc"  && rfcStatus  === "duplicate") ||
    (key === "email"&& emailStatus === "duplicate");

  const isValid = (key: string) =>
    (key === "curp" && curpStatus === "valid") ||
    (key === "rfc"  && rfcStatus  === "valid") ||
    (key === "email"&& emailStatus === "valid");

  const inputCls = (key: string) => {
    const hasErr = !!fieldErrors[key] || isDuplicate(key);
    const hasOk  = isValid(key) && !fieldErrors[key];
    return `w-full rounded-xl border px-3 py-2.5 text-sm transition-all duration-150
      text-slate-900 dark:text-slate-200 placeholder:text-slate-400
      focus:outline-none focus:ring-2
      ${hasErr
        ? "border-red-300 dark:border-red-500/50 bg-red-50/70 dark:bg-red-500/[0.06] focus:ring-red-300/50 focus:border-red-400"
        : hasOk
        ? "border-emerald-400 dark:border-emerald-500/50 bg-emerald-50/40 dark:bg-emerald-500/[0.04] focus:ring-emerald-400/30 focus:border-emerald-500"
        : "border-slate-200 dark:border-white/[0.09] bg-white dark:bg-white/[0.04] focus:ring-cyan-400/30 focus:border-cyan-400"
      }`;
  };


  // ── VIEW MODE ──
  if (!editing) {
    return (
      <div className="px-4 pb-4 space-y-2">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
          <ViewField val={data.nombre}           label="Nombre(s)"          icon="person" />
          <ViewField val={data.apellidos}        label="Apellidos"          icon="family_restroom" />
          <ViewField val={data.curp}             label="CURP"               icon="badge"        mono />
          <ViewField val={data.fecha_nacimiento} label="Fecha de Nacimiento" icon="cake" />
          <ViewField val={data.telefono}         label="Teléfono"           icon="phone" />
          <ViewField val={data.email}            label="Correo"             icon="email" />
          <ViewField val={data.rfc}              label="RFC"                icon="receipt_long" mono />
          <ViewField val={data.ocupacion}        label="Ocupación"          icon="work" />
          <ViewField val={data.estado_civil}     label="Estado Civil"       icon="favorite" />
        </div>
        <ViewField val={data.domicilio} label="Domicilio Completo" icon="home" />
        <div className="flex justify-end pt-1">
          <button
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl text-xs font-bold
              bg-[var(--color-primary)]/10 dark:bg-cyan-500/[0.08]
              text-[var(--color-primary)] dark:text-cyan-400
              border border-[var(--color-primary)]/20 dark:border-cyan-500/20
              hover:bg-[var(--color-primary)]/18 dark:hover:bg-cyan-500/[0.14]
              hover:shadow-sm hover:shadow-[var(--color-primary)]/20
              transition-all duration-150"
          >
            <span className="material-symbols-outlined text-[15px]">edit</span>
            Editar información
          </button>
        </div>
      </div>
    );
  }

  // ── EDIT MODE ──
  const hasErrors = Object.keys(fieldErrors).length > 0;

  return (
    <div className="px-4 pb-4 space-y-3">
      {/* Info hint */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl
        bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/20
        text-[11px] text-blue-600 dark:text-blue-400">
        <span className="material-symbols-outlined text-[13px] shrink-0">info</span>
        Los campos con <span className="text-red-500 font-bold mx-0.5">*</span> son necesarios para ser Socio. Los demás son opcionales pero se validan si los rellenas.
      </div>

      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
        {/* nombre */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            Nombre(s) <span className="text-red-400">*</span>
          </label>
          <input value={form.nombre} onChange={set("nombre")} placeholder="Juan Carlos"
            className={inputCls("nombre")} />
          <FieldErr error={fieldErrors["nombre"]} />
        </div>

        {/* apellidos */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            Apellidos <span className="text-red-400">*</span>
          </label>
          <input value={form.apellidos} onChange={set("apellidos")} placeholder="García López"
            className={inputCls("apellidos")} />
          <FieldErr error={fieldErrors["apellidos"]} />
        </div>

        {/* curp */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            CURP
            <span className="text-[10px] text-slate-400 font-normal ml-1">(18 caracteres)</span>
          </label>
          <input value={form.curp} onChange={set("curp")} onBlur={handleCurpBlur}
            placeholder="GARL000101HDFXXX00"
            maxLength={18} className={`${inputCls("curp")} font-mono uppercase tracking-widest`} />
          <FieldErr error={fieldErrors["curp"]} />
          <UniqueMsg k="curp" status={curpStatus} msg={curpMsg} />
        </div>

        {/* fecha_nacimiento */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            Fecha de Nacimiento
          </label>
          <input type="date" value={form.fecha_nacimiento} onChange={set("fecha_nacimiento")}
            className={inputCls("fecha_nacimiento")} />
          <FieldErr error={fieldErrors["fecha_nacimiento"]} />
        </div>

        {/* telefono */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            Teléfono
            <span className="text-[10px] text-slate-400 font-normal ml-1">(10 dígitos)</span>
          </label>
          <input value={form.telefono} onChange={set("telefono")} placeholder="5512345678"
            maxLength={10} className={inputCls("telefono")} />
          <FieldErr error={fieldErrors["telefono"]} />
        </div>

        {/* email */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            Correo Electrónico
          </label>
          <input type="email" value={form.email} onChange={set("email")} onBlur={handleEmailBlur}
            placeholder="juan@ejemplo.com" className={inputCls("email")} />
          <FieldErr error={fieldErrors["email"]} />
          <UniqueMsg k="email" status={emailStatus} msg={emailMsg} />
        </div>

        {/* rfc */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">RFC</label>
          <input value={form.rfc} onChange={set("rfc")} onBlur={handleRfcBlur}
            placeholder="GARL000101XXX"
            className={`${inputCls("rfc")} font-mono uppercase tracking-widest`} />
          <FieldErr error={fieldErrors["rfc"]} />
          <UniqueMsg k="rfc" status={rfcStatus} msg={rfcMsg} />
        </div>

        {/* ocupacion */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Ocupación</label>
          <input value={form.ocupacion} onChange={set("ocupacion")} placeholder="Agricultor"
            className={inputCls("ocupacion")} />
          <FieldErr error={fieldErrors["ocupacion"]} />
        </div>

        {/* estado_civil */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Estado Civil</label>
          <select value={form.estado_civil} onChange={set("estado_civil")} className={inputCls("estado_civil")}>
            <option value="">Seleccionar...</option>
            {ESTADOS_CIVIL.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <FieldErr error={fieldErrors["estado_civil"]} />
        </div>
      </div>

      {/* Domicilio — full width */}
      <div>
        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
          Domicilio Completo
          <span className="text-[10px] text-slate-400 font-normal ml-1">(calle, número, colonia, municipio)</span>
        </label>
        <input value={form.domicilio} onChange={set("domicilio")}
          placeholder="Calle Hidalgo 42, Col. Centro, Municipio"
          className={inputCls("domicilio")} />
        <FieldErr error={fieldErrors["domicilio"]} />
      </div>

      {/* Error summary */}
      {hasErrors && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl
          bg-red-50 dark:bg-red-500/10 border border-red-200/80 dark:border-red-500/20
          text-xs text-red-600 dark:text-red-400">
          <span className="material-symbols-outlined text-[14px] shrink-0 mt-0.5">warning</span>
          <p className="font-medium">
            {Object.keys(fieldErrors).length === 1
              ? "Hay 1 campo con error — revísalo antes de guardar."
              : `Hay ${Object.keys(fieldErrors).length} campos con errores — revísalos antes de guardar.`
            }
          </p>
        </div>
      )}

      {saveError && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl
          bg-red-50 dark:bg-red-500/10 border border-red-200/80 dark:border-red-500/20
          text-xs text-red-600 dark:text-red-400">
          <span className="material-symbols-outlined text-[14px]">error</span>
          {saveError}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 justify-end pt-1">
        <button
          onClick={() => {
            setForm(data); setEditing(false); setFieldErrors({});
            setCurpStatus("idle"); setRfcStatus("idle"); setEmailStatus("idle");
          }}
          className="h-9 px-4 rounded-xl text-xs font-semibold
            border border-slate-200 dark:border-white/[0.09]
            text-slate-600 dark:text-slate-400
            hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-all"
        >
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="h-9 px-5 rounded-xl text-xs font-bold
            bg-[var(--color-primary)] text-white
            hover:opacity-90 disabled:opacity-50 transition-all
            inline-flex items-center gap-2
            shadow-md shadow-[var(--color-primary)]/25"
        >
          {saving
            ? <><span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span> Guardando...</>
            : <><span className="material-symbols-outlined text-[14px]">save</span> Guardar cambios</>
          }
        </button>
      </div>
    </div>
  );
}

// ─── Document Row ─────────────────────────────────────────────────────────────
function DocumentRow({
  tipo, url, socioDataId, folio, onSuccess,
}: {
  tipo: TipoDoc; url: string | null; socioDataId: string; folio: string;
  onSuccess: (tipo: TipoDoc, newUrl: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const inputRef              = useRef<HTMLInputElement>(null);
  const meta                  = DOC_META[tipo];

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("socio_data_id", socioDataId);
    fd.append("tipo",          tipo);
    fd.append("folio",         folio);
    fd.append("archivo",       file);
    setError(null);
    setPending(true);
    try {
      const result = await actualizarDocumentoSocio(fd);
      if (result.success && result.url) onSuccess(tipo, result.url);
      else setError(result.error ?? "Error al subir.");
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className={`relative flex items-center gap-3.5 p-3.5 rounded-2xl border transition-all
      ${url
        ? "bg-emerald-50/70 dark:bg-emerald-500/[0.06] border-emerald-200/80 dark:border-emerald-500/20"
        : "bg-white dark:bg-white/[0.025] border-slate-200 dark:border-white/[0.08] hover:border-amber-300/80 dark:hover:border-amber-500/30"
      }`}>
      {/* Status stripe */}
      <div className={`absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-full
        ${url ? "bg-emerald-400" : "bg-amber-400"}`} />

      {/* Icon */}
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ml-2
        ${url
          ? "bg-emerald-100 dark:bg-emerald-500/15 ring-emerald-300/60 dark:ring-emerald-500/25"
          : `${meta.iconBg}`
        }`}>
        <span className={`material-symbols-outlined text-[20px]
          ${url ? "text-emerald-600 dark:text-emerald-400" : meta.accentText}`}>
          {url ? "check_circle" : meta.icon}
        </span>
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-tight">
          {meta.label}
        </p>
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 hover:underline mt-0.5">
            <span className="material-symbols-outlined text-[11px]">open_in_new</span>
            Ver documento subido
          </a>
        ) : (
          <p className="text-xs text-amber-600 dark:text-amber-500 mt-0.5">Pendiente — sube el archivo</p>
        )}
        {error && (
          <p className="text-xs text-red-500 mt-0.5 flex items-center gap-1">
            <span className="material-symbols-outlined text-[11px]">error</span>
            {error}
          </p>
        )}
      </div>

      {/* Upload */}
      <div className="shrink-0">
        <input ref={inputRef} type="file" id={`doc-${tipo}-${folio}`}
          accept=".pdf,.jpg,.jpeg,.png" className="sr-only"
          onChange={handleChange} disabled={pending} />
        <label
          htmlFor={`doc-${tipo}-${folio}`}
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all
            ${pending ? "opacity-50 pointer-events-none" : ""}
            ${url
              ? "bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.14]"
              : "bg-amber-500 text-white hover:bg-amber-600 shadow-sm shadow-amber-500/30"
            }`}
        >
          {pending
            ? <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
            : <span className="material-symbols-outlined text-[13px]">{url ? "upload" : "cloud_upload"}</span>
          }
          <span className="hidden sm:inline">{url ? "Reemplazar" : "Subir"}</span>
        </label>
      </div>
    </div>
  );
}

// ─── Medidor Row ──────────────────────────────────────────────────────────────
function MedidorRow({ contrato, onActualizado }: {
  contrato: ContratoMedidorDetalle; onActualizado: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [valor,    setValor]    = useState("");
  const [saving,   setSaving]   = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [done,     setDone]     = useState(false);

  const lecIni    = contrato.medidor?.lectura_inicial ?? null;
  const needsUpdate = !done && (lecIni === 0 || lecIni === null);

  async function handleGuardar() {
    const num = parseFloat(valor);
    if (isNaN(num) || num < 0) { setError("Ingresa un número válido ≥ 0."); return; }
    setError(null); setSaving(true);
    const res = await actualizarLecturaInicialMedidor(contrato.id, num);
    setSaving(false);
    if (res.success) { setDone(true); setEditando(false); onActualizado(); }
    else setError(res.error ?? "Error al guardar.");
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden">
      {/* Card header */}
      <div className="flex items-center gap-3 px-4 py-3
        bg-gradient-to-r from-cyan-50/80 to-sky-50/60 dark:from-cyan-500/[0.06] dark:to-sky-500/[0.04]
        border-b border-slate-200/60 dark:border-white/[0.06]">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg
          bg-cyan-100 dark:bg-cyan-500/15 ring-1 ring-cyan-300/60 dark:ring-cyan-500/25">
          <span className="material-symbols-outlined text-[16px] text-cyan-600 dark:text-cyan-400">water_drop</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
              {contrato.numero_contrato}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide
              ${contrato.estado === "activo"
                ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                : "bg-slate-200 dark:bg-white/[0.10] text-slate-500"
              }`}>
              {contrato.estado}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {contrato.direccion_suministro}
          </p>
        </div>
      </div>

      {contrato.medidor && (
        <div className="px-4 py-3 space-y-2.5 bg-white/60 dark:bg-transparent">
          <div className="flex items-center gap-4 flex-wrap text-xs">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[13px] text-slate-400">speed</span>
              <span className="text-slate-500">Medidor:</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {contrato.medidor.numero_serie}
              </span>
            </div>
            {!needsUpdate && (
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[13px] text-slate-400">straighten</span>
                <span className="text-slate-500">Lectura inicial:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {done ? valor : (contrato.medidor.ultima_lectura ?? 0)} m³
                </span>
              </div>
            )}
          </div>

          {needsUpdate && !editando && (
            <div className="flex items-center gap-3 p-3 rounded-xl
              bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20">
              <span className="material-symbols-outlined text-[16px] text-amber-500 shrink-0">warning</span>
              <p className="flex-1 text-xs text-amber-700 dark:text-amber-400 leading-snug">
                Lectura inicial en 0 — actualiza con la medida real del medidor
              </p>
              <button onClick={() => setEditando(true)}
                className="h-7 px-3 rounded-lg text-xs font-bold bg-amber-500 text-white hover:bg-amber-600 shrink-0 transition-colors">
                Actualizar
              </button>
            </div>
          )}

          {editando && (
            <div className="space-y-2">
              <div className="flex gap-2 items-start">
                <input type="number" min="0" step="0.01" value={valor}
                  onChange={e => { setValor(e.target.value); setError(null); }}
                  placeholder="Lectura actual en m³"
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-white/[0.09]
                    bg-white dark:bg-white/[0.04] text-sm text-slate-900 dark:text-slate-200
                    focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400 transition-all" />
                <button onClick={handleGuardar} disabled={saving}
                  className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--color-primary)] text-white
                    hover:opacity-90 disabled:opacity-50 transition-all inline-flex items-center gap-1.5
                    shadow-sm shadow-[var(--color-primary)]/25">
                  {saving
                    ? <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                    : <span className="material-symbols-outlined text-[13px]">save</span>
                  }
                  {saving ? "..." : "Guardar"}
                </button>
                <button onClick={() => { setEditando(false); setError(null); setValor(""); }}
                  className="h-9 w-9 rounded-xl flex items-center justify-center
                    text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors">
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
              {error && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[12px]">error</span>
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Modal ───────────────────────────────────────────────────────────────
interface Props {
  socio: SocioDetalle | null;
  onClose: () => void;
  onDocumentoActualizado?: () => void;
}

export default function VerSocioModal({ socio, onClose, onDocumentoActualizado }: Props) {
  const [localData, setLocalData] = useState<PersonalData>(() => ({
    nombre:           socio?.nombre                    ?? "",
    apellidos:        socio?.apellidos                 ?? "",
    curp:             socio?.curp                      ?? "",
    fecha_nacimiento: socio?.fecha_nacimiento          ?? "",
    domicilio:        socio?.domicilio                 ?? "",
    telefono:         socio?.telefono                  ?? "",
    email:            socio?.email                     ?? "",
    rfc:              socio?.socio_data?.rfc           ?? "",
    ocupacion:        socio?.socio_data?.ocupacion     ?? "",
    estado_civil:     socio?.socio_data?.estado_civil  ?? "",
  }));

  const [docUrls, setDocUrls] = useState<Record<TipoDoc, string | null>>({
    acta_nacimiento: socio?.socio_data?.acta_nacimiento_url ?? null,
    ine:             socio?.socio_data?.ine_url             ?? null,
    documento_curp:  socio?.socio_data?.documento_curp_url  ?? null,
  });

  const [socioDataId, setSocioDataId]       = useState(socio?.socio_data?.id ?? null);
  const [rolId, setRolId]                   = useState(socio?.rol_id ?? 6);
  const [rolPromovido, setRolPromovido]     = useState(false);
  const [saving, setSaving]                 = useState(false);
  const [saveError, setSaveError]           = useState<string | null>(null);
  const [seccion, setSeccion]               = useState<SeccionActiva>("personal");

  if (!socio) return null;
  const socioId = socio.id;

  // Completion
  const completion = useMemo(() => {
    const checks = [
      !!localData.nombre?.trim(),
      !!localData.apellidos?.trim(),
      !!localData.curp?.trim(),
      !!localData.fecha_nacimiento,
      !!localData.domicilio?.trim(),
      !!localData.telefono?.trim(),
      !!docUrls.acta_nacimiento,
      !!docUrls.ine,
      !!docUrls.documento_curp,
    ];
    const done = checks.filter(Boolean).length;
    return { done, total: checks.length, pct: Math.round((done / checks.length) * 100) };
  }, [localData, docUrls]);

  const personalDone = [
    !!localData.nombre, !!localData.apellidos, !!localData.curp,
    !!localData.fecha_nacimiento, !!localData.domicilio, !!localData.telefono,
  ].filter(Boolean).length;
  const docsDone = [!!docUrls.acta_nacimiento, !!docUrls.ine, !!docUrls.documento_curp].filter(Boolean).length;

  async function handleSavePersonal(data: PersonalData) {
    setSaving(true); setSaveError(null);
    const result = await actualizarDatosCiudadano(socioId, socioDataId, data);
    setSaving(false);
    if (!result.success) { setSaveError(result.error ?? "Error al guardar."); return; }
    if (result.newSocioDataId) setSocioDataId(result.newSocioDataId);
    setLocalData(data);
    await checkRoleUpgrade();
    onDocumentoActualizado?.();
  }

  async function handleDocSuccess(tipo: TipoDoc, newUrl: string) {
    setDocUrls(prev => ({ ...prev, [tipo]: newUrl }));
    await checkRoleUpgrade();
    onDocumentoActualizado?.();
  }

  async function checkRoleUpgrade() {
    if (rolId === 3) return;
    const result = await verificarYActualizarRol(socioId);
    if (result.rolActualizado && result.nuevoRol === 3) {
      setRolId(3);
      setRolPromovido(true);
      setTimeout(() => setRolPromovido(false), 6000);
    }
  }

  const toggle = (s: SeccionActiva) => setSeccion(prev => prev === s ? null : s);

  const isSocio = rolId === 3;
  const initials = [localData.nombre?.[0], localData.apellidos?.[0]]
    .filter(Boolean).join("").toUpperCase() || "?";

  return (
    <ModalBackdrop>
      <ModalPanel size="xl">
        {/* Gradient accent top bar */}
        <div className="h-1 w-full bg-gradient-to-r from-cyan-500 via-[var(--color-primary)] to-sky-400 rounded-t-2xl shrink-0" />

        {/* ── Header ── */}
        <div className="relative px-4 sm:px-6 pt-4 pb-4 border-b border-slate-100 dark:border-white/[0.06] shrink-0 overflow-hidden">
          {/* Ambient glow decoration */}
          <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full
            bg-gradient-to-br from-cyan-400 to-blue-500 opacity-[0.08] dark:opacity-[0.05]
            blur-3xl pointer-events-none" />

          <div className="relative flex items-start justify-between gap-3">
            {/* Avatar + info */}
            <div className="flex items-center gap-3.5 flex-1 min-w-0">
              {/* Avatar with role indicator */}
              <div className="relative shrink-0">
                <div className="flex h-[52px] w-[52px] sm:h-14 sm:w-14 items-center justify-center rounded-2xl
                  bg-gradient-to-br from-[#0A4F6F] via-[#0d7fa3] to-[#1592AB]
                  shadow-lg shadow-cyan-500/25">
                  <span className="text-lg sm:text-xl font-black text-white tracking-tight">
                    {initials}
                  </span>
                </div>
                {/* Role indicator dot */}
                <div className={`absolute -bottom-1 -right-1 h-5 w-5 rounded-full
                  border-2 border-white dark:border-[#0d1117]
                  flex items-center justify-center
                  ${isSocio ? "bg-blue-500" : "bg-amber-400"}`}>
                  <span className="material-symbols-outlined text-[10px] text-white">
                    {isSocio ? "verified" : "person"}
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {localData.nombre || "Sin nombre"}{localData.apellidos ? ` ${localData.apellidos}` : ""}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {/* Role badge */}
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                    text-[10px] font-bold ring-1 transition-all duration-500
                    ${isSocio
                      ? "bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 ring-blue-300/60 dark:ring-blue-500/30"
                      : "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 ring-amber-300/60 dark:ring-amber-500/30"
                    } ${rolPromovido ? "scale-110" : ""}`}>
                    <span className="material-symbols-outlined text-[10px]">
                      {isSocio ? "verified" : "person_outline"}
                    </span>
                    {isSocio ? "Socio" : "Usuario del Pozo"}
                  </span>

                  {/* Fuente badge */}
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                    text-[10px] font-bold ring-1
                    ${socio.fuente === "HYDRA"
                      ? "bg-cyan-100 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 ring-cyan-300/60 dark:ring-cyan-500/25"
                      : "bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 ring-emerald-300/60 dark:ring-emerald-500/25"
                    }`}>
                    <span className="material-symbols-outlined text-[10px]">
                      {socio.fuente === "HYDRA" ? "water_drop" : "upload_file"}
                    </span>
                    {socio.fuente}
                  </span>

                  {/* Folio */}
                  <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 hidden sm:inline">
                    {socio.folio}
                  </span>
                </div>
              </div>
            </div>

            {/* Close */}
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0
                text-slate-400 hover:text-slate-700 dark:hover:text-white
                hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-all"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Promotion banner */}
          {rolPromovido && (
            <div className="mt-3 flex items-center gap-3 px-4 py-3 rounded-xl
              bg-gradient-to-r from-emerald-50 to-cyan-50 dark:from-emerald-500/10 dark:to-cyan-500/10
              border border-emerald-200/80 dark:border-emerald-500/25">
              <span className="material-symbols-outlined text-[22px] text-emerald-500 shrink-0">celebration</span>
              <div>
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">¡Perfil completo!</p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-500">
                  Este ciudadano ha sido promovido automáticamente a <strong>Socio</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Body (accordion) ── */}
        <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-white/[0.05]"
          style={{ maxHeight: "58vh" }}>

          {/* Personal */}
          <div>
            <SectionHeader
              icon="person" title="Información Personal"
              done={personalDone} total={6} accent="cyan"
              active={seccion === "personal"}
              onToggle={() => toggle("personal")}
            />
            {seccion === "personal" && (
              <PersonalSection
                data={localData} onSave={handleSavePersonal}
                saving={saving} error={saveError}
              />
            )}
          </div>

          {/* Documentos */}
          <div>
            <SectionHeader
              icon="folder_open" title="Documentos de Identidad"
              done={docsDone} total={3} accent="amber"
              active={seccion === "documentos"}
              onToggle={() => toggle("documentos")}
            />
            {seccion === "documentos" && (
              <div className="px-4 pb-4 space-y-2.5">
                {socioDataId ? (
                  (["acta_nacimiento", "ine", "documento_curp"] as TipoDoc[]).map(tipo => (
                    <DocumentRow
                      key={tipo} tipo={tipo} url={docUrls[tipo]}
                      socioDataId={socioDataId} folio={socio.folio}
                      onSuccess={handleDocSuccess}
                    />
                  ))
                ) : (
                  <div className="flex items-start gap-3 p-4 rounded-2xl
                    bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20">
                    <span className="material-symbols-outlined text-[20px] text-amber-500 shrink-0 mt-0.5">info</span>
                    <div className="text-xs text-amber-700 dark:text-amber-400">
                      <p className="font-bold mb-0.5">Guarda primero los datos personales</p>
                      <p className="opacity-80">Para subir documentos necesitas guardar al menos el nombre del socio.</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tomas */}
          {socio.contratos.length > 0 && (
            <div>
              <SectionHeader
                icon="water_drop" title={`Tomas de Agua (${socio.contratos.length})`}
                done={socio.contratos.length} total={socio.contratos.length} accent="sky"
                active={seccion === "tomas"}
                onToggle={() => toggle("tomas")}
              />
              {seccion === "tomas" && (
                <div className="px-4 pb-4 space-y-2.5">
                  {socio.contratos.map(c => (
                    <MedidorRow key={c.id} contrato={c} onActualizado={() => onDocumentoActualizado?.()} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 dark:border-white/[0.06]
          bg-slate-50/60 dark:bg-white/[0.015] shrink-0">
          {/* Completion bar */}
          <div className="h-1.5 w-full bg-slate-200/80 dark:bg-white/[0.07] rounded-full overflow-hidden mb-3">
            <div
              className={`h-full rounded-full transition-all duration-700
                ${completion.pct >= 100 ? "bg-emerald-500" : completion.pct >= 60 ? "bg-amber-400" : "bg-[var(--color-primary)]"}`}
              style={{ width: `${completion.pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {completion.pct >= 100
                ? "✓ Perfil completo — todos los campos requeridos están llenos"
                : `${completion.total - completion.done} campos requeridos por completar`
              }
            </p>
            <Button onClick={onClose} className="h-9 px-5 shrink-0">Cerrar</Button>
          </div>
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
