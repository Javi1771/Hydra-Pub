"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface ApiResult {
  status: number;
  ok: boolean;
  data: unknown;
  duration: number;
}

// ─── Fetch helper ─────────────────────────────────────────────────────────────

async function api(
  method: "GET" | "POST",
  path: string,
  token: string,
  body?: object
): Promise<ApiResult> {
  const t0  = Date.now();
  const res = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data, duration: Date.now() - t0 };
}

// ─── Componentes UI ───────────────────────────────────────────────────────────

function ResultPanel({ result }: { result: ApiResult | null }) {
  if (!result) return null;
  return (
    <div className={`mt-3 rounded-xl overflow-hidden border ${
      result.ok ? "border-green-300 dark:border-green-700" : "border-red-300 dark:border-red-700"
    }`}>
      <div className={`flex items-center gap-3 px-4 py-2 text-xs font-mono ${
        result.ok
          ? "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300"
          : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
      }`}>
        <span className="font-bold">HTTP {result.status}</span>
        <span>{result.ok ? "OK" : "Error"}</span>
        <span className="ml-auto text-slate-400">{result.duration}ms</span>
      </div>
      <pre className="p-4 text-xs overflow-x-auto bg-slate-950 text-slate-200 max-h-80">
        {JSON.stringify(result.data, null, 2)}
      </pre>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="glass-panel rounded-2xl p-5 space-y-3">{children}</div>;
}

function SectionTitle({ icon, title, subtitle }: { icon: string; title: string; subtitle?: string }) {
  return (
    <div className="flex items-start gap-2 mb-1 mt-6">
      <span className="material-symbols-outlined text-[18px] text-violet-400 mt-0.5">{icon}</span>
      <div>
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider">{title}</h3>
        {subtitle && <p className="text-xs text-slate-400 mt-0.5 normal-case font-normal">{subtitle}</p>}
      </div>
    </div>
  );
}

function Badge({ method }: { method: "GET" | "POST" }) {
  return (
    <span className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono ${
      method === "GET"
        ? "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400"
        : "bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
    }`}>{method}</span>
  );
}

function StepBadge({ label }: { label: string }) {
  return (
    <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20">
      {label}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1">{label}</label>
      {children}
    </div>
  );
}

function Grid2({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

function Sel({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Field label={label}>
      <select value={value} onChange={e => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm px-3 py-2">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

// Muestra el contrato_id activo como pill informativo
function ContratoActivo({ id }: { id: string }) {
  if (!id) return (
    <p className="text-xs text-amber-500 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-700">
      No hay contrato_id activo. Haz login primero.
    </p>
  );
  return (
    <p className="text-xs font-mono text-violet-500 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20 px-3 py-1.5 rounded-lg border border-violet-200 dark:border-violet-700 truncate">
      contrato_id: {id}
    </p>
  );
}

const METODOS = [
  { value: "tarjeta",       label: "tarjeta" },
  { value: "transferencia", label: "transferencia" },
  { value: "externo",       label: "externo" },
];

// ─── Página ───────────────────────────────────────────────────────────────────

export default function ApiTesterPage() {
  const ic      = "w-full";
  const spinner = <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>;
  const run     = <span className="material-symbols-outlined text-[16px] mr-1">send</span>;

  // ── Sesión compartida ─────────────────────────────────────────────────────
  const [token,       setToken]       = useState("");
  const [citizenId,   setCitizenId]   = useState("");
  const [contratoId,  setContratoId]  = useState("");

  // ── 1. Login ──────────────────────────────────────────────────────────────
  const [loginId,  setLoginId]  = useState("");
  const [loginPwd, setLoginPwd] = useState("");
  const [loginRes, setLoginRes] = useState<ApiResult | null>(null);
  const [loginBusy,setLoginBusy]= useState(false);

  // ── 2. Perfil ─────────────────────────────────────────────────────────────
  const [meRes,  setMeRes]  = useState<ApiResult | null>(null);
  const [meBusy, setMeBusy] = useState(false);

  // ── 3. Cuenta actual ──────────────────────────────────────────────────────
  const [cuentaRes,  setCuentaRes]  = useState<ApiResult | null>(null);
  const [cuentaBusy, setCuentaBusy] = useState(false);

  // ── 4. Recibos por cobrar ─────────────────────────────────────────────────
  const [pendEstado, setPendEstado] = useState("pendiente");
  const [pendRes,  setPendRes]  = useState<ApiResult | null>(null);
  const [pendBusy, setPendBusy] = useState(false);

  // ── 5. Pagar recibo ───────────────────────────────────────────────────────
  const [payRId,     setPayRId]     = useState("");
  const [payMetodo,  setPayMetodo]  = useState("externo");
  const [payRef,     setPayRef]     = useState("");
  const [payUrl,     setPayUrl]     = useState("");
  const [payRes,     setPayRes]     = useState<ApiResult | null>(null);
  const [payBusy,    setPayBusy]    = useState(false);

  // ── 6. Historial recibos ──────────────────────────────────────────────────
  const [histEstado,  setHistEstado]  = useState("pagado");
  const [histTipo,    setHistTipo]    = useState("");
  const [histDesde,   setHistDesde]   = useState("");
  const [histHasta,   setHistHasta]   = useState("");
  const [histLimit,   setHistLimit]   = useState("12");
  const [histRes,     setHistRes]     = useState<ApiResult | null>(null);
  const [histBusy,    setHistBusy]    = useState(false);

  // ── 7. Ticket de recibo pagado ────────────────────────────────────────────
  const [tktId,   setTktId]   = useState("");
  const [tktRes,  setTktRes]  = useState<ApiResult | null>(null);
  const [tktBusy, setTktBusy] = useState(false);

  // ── 8. Cooperaciones pendientes ───────────────────────────────────────────
  const [coopEstado,  setCoopEstado]  = useState("");
  const [coopRes,     setCoopRes]     = useState<ApiResult | null>(null);
  const [coopBusy,    setCoopBusy]    = useState(false);

  // ── 9. Pagar cooperación ──────────────────────────────────────────────────
  const [cpId,     setCpId]     = useState("");
  const [cpMonto,  setCpMonto]  = useState("");
  const [cpMetodo, setCpMetodo] = useState("externo");
  const [cpRef,    setCpRef]    = useState("");
  const [cpUrl,    setCpUrl]    = useState("");
  const [cpRes,    setCpRes]    = useState<ApiResult | null>(null);
  const [cpBusy,   setCpBusy]   = useState(false);

  // ── 10. Registrar comprobante ─────────────────────────────────────────────
  const [compRId,    setCompRId]    = useState("");
  const [compCId,    setCompCId]    = useState("");
  const [compMonto,  setCompMonto]  = useState("");
  const [compMetodo, setCompMetodo] = useState("externo");
  const [compRef,    setCompRef]    = useState("");
  const [compNotas,  setCompNotas]  = useState("");
  const [compRes,    setCompRes]    = useState<ApiResult | null>(null);
  const [compBusy,   setCompBusy]   = useState(false);

  // ── 11. Consultar comprobantes ────────────────────────────────────────────
  const [cgetRId,   setCgetRId]   = useState("");
  const [cgetCId,   setCgetCId]   = useState("");
  const [cgetRes,   setCgetRes]   = useState<ApiResult | null>(null);
  const [cgetBusy,  setCgetBusy]  = useState(false);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  async function doLogin() {
    setLoginBusy(true);
    const r = await api("POST", "/api/ciudadanos/auth/login", "", {
      identifier: loginId.trim(),
      password: loginPwd,
    });
    setLoginRes(r);
    if (r.ok) {
      const d = r.data as any;
      if (d?.access_token)               setToken(d.access_token);
      if (d?.citizen?.id)                setCitizenId(d.citizen.id);
      if (d?.contratos?.[0]?.contrato_id) setContratoId(d.contratos[0].contrato_id);
    }
    setLoginBusy(false);
  }

  async function doMe() {
    setMeBusy(true);
    setMeRes(await api("GET", "/api/ciudadanos/me", token));
    setMeBusy(false);
  }

  async function doCuenta() {
    setCuentaBusy(true);
    const qs = new URLSearchParams();
    if (contratoId) qs.set("contrato_id", contratoId);
    setCuentaRes(await api("GET", `/api/ciudadanos/me/cuenta?${qs}`, token));
    setCuentaBusy(false);
  }

  async function doPendientes() {
    setPendBusy(true);
    const qs = new URLSearchParams();
    if (contratoId) qs.set("contrato_id", contratoId);
    qs.set("estado", pendEstado);
    qs.set("limit", "50");
    setPendRes(await api("GET", `/api/ciudadanos/me/recibos?${qs}`, token));
    setPendBusy(false);
  }

  async function doPayRecibo() {
    setPayBusy(true);
    const body: Record<string, string> = { metodo_pago: payMetodo };
    if (payRef) body.referencia_externa = payRef;
    if (payUrl) body.comprobante_url    = payUrl;
    setPayRes(await api("POST", `/api/ciudadanos/me/recibos/${payRId.trim()}/pagar`, token, body));
    setPayBusy(false);
  }

  async function doHistorial() {
    setHistBusy(true);
    const qs = new URLSearchParams();
    if (contratoId)   qs.set("contrato_id", contratoId);
    if (histEstado)   qs.set("estado",  histEstado);
    if (histTipo)     qs.set("tipo",    histTipo);
    if (histDesde)    qs.set("desde",   histDesde);
    if (histHasta)    qs.set("hasta",   histHasta);
    if (histLimit)    qs.set("limit",   histLimit);
    setHistRes(await api("GET", `/api/ciudadanos/me/recibos?${qs}`, token));
    setHistBusy(false);
  }

  async function doTicket() {
    setTktBusy(true);
    setTktRes(null);
    try {
      const t0  = Date.now();
      const res = await fetch(`/api/ciudadanos/me/recibos/${tktId.trim()}/ticket`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const dur = Date.now() - t0;
      if (res.ok) {
        const blob = await res.blob();
        const url  = URL.createObjectURL(blob);
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        setTktRes({ status: res.status, ok: true, data: { mensaje: "PDF abierto en nueva pestaña" }, duration: dur });
      } else {
        const data = await res.json().catch(() => null);
        setTktRes({ status: res.status, ok: false, data, duration: dur });
      }
    } catch (e: unknown) {
      setTktRes({ status: 0, ok: false, data: { error: e instanceof Error ? e.message : "Error de red" }, duration: 0 });
    }
    setTktBusy(false);
  }

  async function doCooperaciones() {
    setCoopBusy(true);
    const qs = new URLSearchParams();
    if (contratoId) qs.set("contrato_id", contratoId);
    if (coopEstado) qs.set("estado", coopEstado);
    setCoopRes(await api("GET", `/api/ciudadanos/me/cooperaciones?${qs}`, token));
    setCoopBusy(false);
  }

  async function doPayCoop() {
    setCpBusy(true);
    const body: Record<string, string | number> = {
      metodo_pago: cpMetodo,
      monto:       Number(cpMonto),
    };
    if (cpRef) body.referencia_externa = cpRef;
    if (cpUrl) body.comprobante_url    = cpUrl;
    setCpRes(await api("POST", `/api/ciudadanos/me/cooperaciones/${cpId.trim()}/pagar`, token, body));
    setCpBusy(false);
  }

  async function doComprobante() {
    setCompBusy(true);
    const body: Record<string, unknown> = {
      monto:             Number(compMonto),
      metodo_pago:       compMetodo,
      referencia_externa: compRef,
    };
    if (compRId)   body.recibo_id            = compRId;
    if (compCId)   body.cooperacion_socio_id = compCId;
    if (compNotas) body.notas               = compNotas;
    setCompRes(await api("POST", "/api/ciudadanos/me/comprobantes", token, body));
    setCompBusy(false);
  }

  async function doGetComprobantes() {
    setCgetBusy(true);
    const qs = new URLSearchParams();
    if (cgetRId) qs.set("recibo_id",            cgetRId);
    if (cgetCId) qs.set("cooperacion_socio_id", cgetCId);
    setCgetRes(await api("GET", `/api/ciudadanos/me/comprobantes?${qs}`, token));
    setCgetBusy(false);
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      {/* Header */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117] sticky top-0 z-30 shrink-0">
        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400">api</span>
            <span className="text-[11px] font-medium text-slate-400 uppercase tracking-widest">Desarrollo</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Portal Ciudadano · API Tester
          </h2>
        </div>
        <span className="shrink-0 text-xs text-amber-500 font-medium px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700">
          Solo para pruebas
        </span>
      </header>

      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-4 max-w-4xl mx-auto w-full">

        {/* ══════════════════════════════════════════
            BLOQUE A — AUTENTICACIÓN
        ══════════════════════════════════════════ */}
        <SectionTitle icon="lock" title="Autenticación" />

        {/* 1. Login */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="POST" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/auth/login</code>
            <StepBadge label="PASO 1" />
          </div>
          <p className="text-xs text-slate-400">
            Ingresa tu <strong>folio</strong> (ej. <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">HY-001</code>) o
            tu <strong>email</strong> + contraseña. El token y los IDs se auto-rellenan al tener éxito.
          </p>
          <Grid2>
            <Field label="Folio o email *">
              <Input placeholder="HY-001  o  correo@ejemplo.com" value={loginId}
                onChange={e => setLoginId(e.target.value)} className={ic} />
            </Field>
            <Field label="Contraseña *">
              <Input type="password" placeholder="••••••••" value={loginPwd}
                onChange={e => setLoginPwd(e.target.value)} className={ic} />
            </Field>
          </Grid2>
          <Button onClick={doLogin} disabled={!loginId || !loginPwd || loginBusy}>
            {loginBusy ? spinner : run} Iniciar sesión
          </Button>
          <ResultPanel result={loginRes} />
        </Card>

        {/* Sesión activa */}
        <Card>
          <div className="flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[18px] text-violet-400">manage_accounts</span>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Sesión activa</h3>
            {token
              ? <span className="ml-auto text-[10px] text-emerald-600 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700">Autenticado</span>
              : <span className="ml-auto text-[10px] text-slate-400 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">Sin sesión</span>
            }
          </div>
          <Field label="JWT (access_token)">
            <Input type="password" placeholder="eyJ... (auto-relleno al hacer login)"
              value={token} onChange={e => setToken(e.target.value)} className={ic} />
          </Field>
          <Grid2>
            <Field label="citizen_id (UUID)">
              <Input placeholder="Auto-relleno" value={citizenId}
                onChange={e => setCitizenId(e.target.value)} className={`${ic} font-mono text-xs`} />
            </Field>
            <Field label="contrato_id — editable si tiene varios">
              <Input placeholder="Auto-relleno con el primer contrato activo" value={contratoId}
                onChange={e => setContratoId(e.target.value)} className={`${ic} font-mono text-xs`} />
            </Field>
          </Grid2>
        </Card>

        {/* 2. Perfil */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me</code>
            <StepBadge label="PASO 2" />
          </div>
          <p className="text-xs text-slate-400">Datos personales del ciudadano: nombre, CURP, contratos activos, contraseña temporal.</p>
          <Button onClick={doMe} disabled={!token || meBusy}>
            {meBusy ? spinner : run} Ver perfil
          </Button>
          <ResultPanel result={meRes} />
        </Card>

        {/* ══════════════════════════════════════════
            BLOQUE B — RECIBOS DE AGUA
        ══════════════════════════════════════════ */}
        <SectionTitle
          icon="water_drop"
          title="Recibos de Agua"
          subtitle="Consulta recibos pendientes, paga en línea y descarga tu ticket."
        />

        {/* 3. Cuenta actual */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/cuenta</code>
            <StepBadge label="RESUMEN" />
          </div>
          <p className="text-xs text-slate-400">
            Pantalla principal: todos los <strong>recibos pendientes y vencidos</strong> y <strong>cooperaciones por pagar</strong> (incluyendo vencidas) en una sola llamada.
          </p>
          <ContratoActivo id={contratoId} />
          <Button onClick={doCuenta} disabled={!token || cuentaBusy}>
            {cuentaBusy ? spinner : run} Ver cuenta actual
          </Button>
          <ResultPanel result={cuentaRes} />
        </Card>

        {/* 4. Recibos por cobrar */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/recibos?estado={pendEstado}</code>
          </div>
          <p className="text-xs text-slate-400">
            Lista rápida de recibos por cobrar. Usa <strong>vencido</strong> para ver recibos de meses anteriores no pagados — ambos estados son cobrables.
          </p>
          <ContratoActivo id={contratoId} />
          <Sel label="Estado a consultar" value={pendEstado} onChange={setPendEstado} options={[
            { value: "pendiente", label: "Pendiente (mes actual)" },
            { value: "vencido",   label: "Vencido (meses anteriores sin pagar)" },
          ]} />
          <Button onClick={doPendientes} disabled={!token || pendBusy}>
            {pendBusy ? spinner : run} Ver recibos
          </Button>
          <ResultPanel result={pendRes} />
        </Card>

        {/* 5. Pagar recibo */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="POST" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/recibos/:recibo_id/pagar</code>
            <StepBadge label="PAGAR" />
          </div>
          <p className="text-xs text-slate-400">
            Registra el pago de un recibo <strong>pendiente o vencido</strong>. Incluye la referencia del procesador de pagos.
          </p>
          <Grid2>
            <Field label="recibo_id (UUID) *">
              <Input placeholder="xxxxxxxx-xxxx-..." value={payRId}
                onChange={e => setPayRId(e.target.value)} className={ic} />
            </Field>
            <Sel label="Método de pago *" value={payMetodo} onChange={setPayMetodo} options={METODOS} />
            <Field label="referencia_externa (payment_intent, etc.)">
              <Input placeholder="pi_xxxxxxxxxxxxx" value={payRef}
                onChange={e => setPayRef(e.target.value)} className={ic} />
            </Field>
            <Field label="comprobante_url (opcional)">
              <Input placeholder="https://..." value={payUrl}
                onChange={e => setPayUrl(e.target.value)} className={ic} />
            </Field>
          </Grid2>
          <Button onClick={doPayRecibo} disabled={!token || !payRId || payBusy}>
            {payBusy ? spinner : run} Registrar pago
          </Button>
          <ResultPanel result={payRes} />
        </Card>

        {/* 6. Historial de recibos */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/recibos</code>
            <StepBadge label="HISTORIAL" />
          </div>
          <p className="text-xs text-slate-400">
            Historial completo de recibos. Filtra por estado para ver los pagados, o usa fechas para consultar periodos anteriores.
          </p>
          <ContratoActivo id={contratoId} />
          <div className="grid grid-cols-2 gap-3">
            <Sel label="Estado" value={histEstado} onChange={setHistEstado} options={[
              { value: "",           label: "Todos" },
              { value: "pendiente",  label: "Pendiente" },
              { value: "pagado",     label: "Pagado" },
              { value: "vencido",    label: "Vencido" },
              { value: "cancelado",  label: "Cancelado" },
            ]} />
            <Sel label="Tipo" value={histTipo} onChange={setHistTipo} options={[
              { value: "",            label: "Todos" },
              { value: "agua",        label: "Agua" },
              { value: "cooperacion", label: "Cooperación" },
            ]} />
            <Field label="Desde (YYYY-MM-DD)">
              <Input type="date" value={histDesde} onChange={e => setHistDesde(e.target.value)} className={ic} />
            </Field>
            <Field label="Hasta (YYYY-MM-DD)">
              <Input type="date" value={histHasta} onChange={e => setHistHasta(e.target.value)} className={ic} />
            </Field>
            <Field label="Límite (máx 50)">
              <Input type="number" value={histLimit} onChange={e => setHistLimit(e.target.value)} className={ic} />
            </Field>
          </div>
          <Button onClick={doHistorial} disabled={!token || histBusy}>
            {histBusy ? spinner : run} Consultar historial
          </Button>
          <ResultPanel result={histRes} />
        </Card>

        {/* 7. Ticket */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/recibos/:recibo_id/ticket</code>
            <StepBadge label="TICKET" />
          </div>
          <p className="text-xs text-slate-400">
            Ticket de pago de un recibo <strong>ya cobrado</strong>. Devuelve el <strong>PDF con nuestro diseño</strong> — abre directo en nueva pestaña. Obtén el <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">recibo_id</code> del historial.
          </p>
          <Field label="recibo_id (UUID) *">
            <Input placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={tktId}
              onChange={e => setTktId(e.target.value)} className={ic} />
          </Field>
          <Button onClick={doTicket} disabled={!token || !tktId || tktBusy}>
            {tktBusy ? spinner : run} Ver ticket
          </Button>
          <ResultPanel result={tktRes} />
        </Card>

        {/* ══════════════════════════════════════════
            BLOQUE C — COOPERACIONES
        ══════════════════════════════════════════ */}
        <SectionTitle
          icon="handshake"
          title="Cooperaciones"
          subtitle="Cooperaciones grandes (≥ $1,000) asignadas al ciudadano. Las pequeñas vienen incluidas en el recibo de agua."
        />

        {/* Multas — referencia rápida */}
        <div className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/30 p-4 space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-violet-500">info</span>
            <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">Campo multa_info en la respuesta</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cuando una cooperación tiene un concepto de multa asociado (<code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">MULTA-&#123;CLAVE&#125;</code>), la respuesta incluye:
          </p>
          <pre className="text-[11px] bg-slate-950 text-slate-200 rounded-lg p-3 overflow-x-auto">{`"multa_info": {
  "tipo": "unica" | "fija" | "incremental",
  "monto_base": 400,        // precio del concepto multa
  "meses_retraso": 7,       // meses desde fecha_fin hasta hoy
  "monto_calculado": 2800   // total según tipo:
                            //  unica:       = monto_base (siempre)
                            //  fija:        = base × meses
                            //  incremental: = base × n×(n+1)/2
}`}</pre>
          <div className="grid grid-cols-3 gap-2 text-[10px]">
            <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2">
              <span className="font-bold text-slate-600 dark:text-slate-300">unica</span>
              <p className="text-slate-400 mt-0.5">$500 siempre, sin importar cuántos meses.</p>
            </div>
            <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2">
              <span className="font-bold text-slate-600 dark:text-slate-300">fija</span>
              <p className="text-slate-400 mt-0.5">$400 × 7 meses = $2,800</p>
            </div>
            <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2">
              <span className="font-bold text-slate-600 dark:text-slate-300">incremental</span>
              <p className="text-slate-400 mt-0.5">$200+$400+$600 = $1,200 (3 meses)</p>
            </div>
          </div>
        </div>

        {/* 8. Ver cooperaciones */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/cooperaciones</code>
          </div>
          <p className="text-xs text-slate-400">
            Por defecto muestra las activas (pendiente + parcial). Las vencidas también incluyen <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">multa_info</code> calculada al momento.
          </p>
          <ContratoActivo id={contratoId} />
          <Sel label="Estado" value={coopEstado} onChange={setCoopEstado} options={[
            { value: "",           label: "Activas (pendiente + parcial)" },
            { value: "pendiente",  label: "Pendiente" },
            { value: "parcial",    label: "Parcial" },
            { value: "completado", label: "Completada" },
            { value: "vencido",    label: "Vencida (incluye multa_info calculada)" },
          ]} />
          <Button onClick={doCooperaciones} disabled={!token || coopBusy}>
            {coopBusy ? spinner : run} Ver cooperaciones
          </Button>
          <ResultPanel result={coopRes} />
        </Card>

        {/* 9. Pagar cooperación */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="POST" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/cooperaciones/:cooperacion_socio_id/pagar</code>
            <StepBadge label="PAGAR" />
          </div>
          <p className="text-xs text-slate-400">
            Paga una cooperación. El monto debe ser <strong>exactamente el saldo pendiente</strong> (pago en una sola exhibición).
          </p>
          <Grid2>
            <Field label="cooperacion_socio_id (UUID) *">
              <Input placeholder="xxxxxxxx-xxxx-..." value={cpId}
                onChange={e => setCpId(e.target.value)} className={ic} />
            </Field>
            <Field label="monto (exacto al saldo pendiente) *">
              <Input type="number" placeholder="0.00" value={cpMonto}
                onChange={e => setCpMonto(e.target.value)} className={ic} />
            </Field>
            <Sel label="Método de pago *" value={cpMetodo} onChange={setCpMetodo} options={METODOS} />
            <Field label="referencia_externa (payment_intent, etc.)">
              <Input placeholder="pi_xxxxxxxxxxxxx" value={cpRef}
                onChange={e => setCpRef(e.target.value)} className={ic} />
            </Field>
            <div className="col-span-2">
              <Field label="comprobante_url (opcional)">
                <Input placeholder="https://..." value={cpUrl}
                  onChange={e => setCpUrl(e.target.value)} className={ic} />
              </Field>
            </div>
          </Grid2>
          <Button onClick={doPayCoop} disabled={!token || !cpId || !cpMonto || cpBusy}>
            {cpBusy ? spinner : run} Registrar pago
          </Button>
          <ResultPanel result={cpRes} />
        </Card>

        {/* ══════════════════════════════════════════
            BLOQUE D — COMPROBANTES
        ══════════════════════════════════════════ */}
        <SectionTitle
          icon="receipt_long"
          title="Comprobantes de Pago"
          subtitle="Registra la referencia del procesador de pagos antes de que el servidor confirme. Útil con Stripe, MercadoPago, etc."
        />

        {/* 10. Registrar comprobante */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="POST" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/comprobantes</code>
          </div>
          <p className="text-xs text-slate-400">
            Guarda la referencia del procesador de pagos asociada a un recibo o cooperación.
            El webhook del procesador confirmará el estado después.
          </p>
          <Grid2>
            <Field label="recibo_id (UUID)">
              <Input placeholder="xxxxxxxx-xxxx-..." value={compRId}
                onChange={e => setCompRId(e.target.value)} className={ic} />
            </Field>
            <Field label="cooperacion_socio_id (UUID)">
              <Input placeholder="xxxxxxxx-xxxx-..." value={compCId}
                onChange={e => setCompCId(e.target.value)} className={ic} />
            </Field>
            <Field label="monto *">
              <Input type="number" placeholder="0.00" value={compMonto}
                onChange={e => setCompMonto(e.target.value)} className={ic} />
            </Field>
            <Sel label="Método de pago *" value={compMetodo} onChange={setCompMetodo} options={METODOS} />
            <div className="col-span-2">
              <Field label="referencia_externa * (payment_intent, charge_id, etc.)">
                <Input placeholder="pi_xxxxxxxxxxxxx" value={compRef}
                  onChange={e => setCompRef(e.target.value)} className={ic} />
              </Field>
            </div>
            <div className="col-span-2">
              <Field label="notas (opcional)">
                <Input placeholder="..." value={compNotas}
                  onChange={e => setCompNotas(e.target.value)} className={ic} />
              </Field>
            </div>
          </Grid2>
          <Button onClick={doComprobante}
            disabled={!token || (!compRId && !compCId) || !compMonto || !compRef || compBusy}>
            {compBusy ? spinner : run} Registrar comprobante
          </Button>
          <ResultPanel result={compRes} />
        </Card>

        {/* 11. Consultar comprobantes */}
        <Card>
          <div className="flex items-center gap-2">
            <Badge method="GET" />
            <code className="text-xs text-slate-600 dark:text-slate-300">/api/ciudadanos/me/comprobantes</code>
          </div>
          <p className="text-xs text-slate-400">
            Consulta los comprobantes registrados para un recibo o cooperación. Útil para verificar el estado del procesador.
          </p>
          <Grid2>
            <Field label="recibo_id (UUID)">
              <Input placeholder="xxxxxxxx-xxxx-..." value={cgetRId}
                onChange={e => setCgetRId(e.target.value)} className={ic} />
            </Field>
            <Field label="cooperacion_socio_id (UUID)">
              <Input placeholder="xxxxxxxx-xxxx-..." value={cgetCId}
                onChange={e => setCgetCId(e.target.value)} className={ic} />
            </Field>
          </Grid2>
          <Button onClick={doGetComprobantes}
            disabled={!token || (!cgetRId && !cgetCId) || cgetBusy}>
            {cgetBusy ? spinner : run} Consultar comprobantes
          </Button>
          <ResultPanel result={cgetRes} />
        </Card>

        <div className="h-8" />
      </div>
    </>
  );
}
