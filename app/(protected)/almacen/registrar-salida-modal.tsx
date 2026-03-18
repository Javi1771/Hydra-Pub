"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registrarSalida, obtenerProveedoresMaterial } from "./actions";
import { notify } from "@/lib/notify";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader, ModalFooter } from "@/components/ui/modal";
import { StepProgress } from "@/components/ui/step-progress";
import { SectionDivider } from "@/components/ui/section-divider";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  MOTIVOS_SALIDA,
  MOTIVO_LABELS,
  MOTIVO_COLORS,
  TIPO_SALIDA_LABELS,
  TIPO_SALIDA_COLORS,
  CATEGORIA_LABELS,
  UNIDAD_LABELS,
  UNIDAD_ABREV,
  ESTADO_STOCK_COLORS,
  getEstadoStock,
  type Material,
  type MotivoSalida,
  type TipoSalidaMovimiento,
  type ProveedorEntrada,
} from "@/types/almacen";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface FormState {
  // cantidad solo se usa cuando NO hay proveedores registrados
  cantidad:      string;
  motivo:        string;
  solicitante:   string;
  orden_trabajo: string;
  observaciones: string;
}

const EMPTY_FORM: FormState = {
  cantidad:      "",
  motivo:        "",
  solicitante:   "",
  orden_trabajo: "",
  observaciones: "",
};

interface Props {
  open:       boolean;
  onClose:    () => void;
  onSuccess:  () => void;
  materiales: Material[];
}

// ─── Tipos internos ───────────────────────────────────────────────────────────

type ModoMargen = "sin_margen" | "diez" | "custom";


const inputNumCls =
  "w-16 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[var(--panel-bg)] " +
  "px-2 py-1.5 text-center text-sm font-medium text-slate-800 dark:text-slate-200 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

// ─── Componente ───────────────────────────────────────────────────────────────

export default function RegistrarSalidaModal({ open, onClose, onSuccess, materiales }: Props) {
  const [step, setStep]                   = useState<"search" | "form" | "summary">("search");
  const [searchQuery, setSearchQuery]     = useState("");
  const [searchResults, setSearchResults] = useState<Material[]>([]);
  const [selected, setSelected]           = useState<Material | null>(null);
  const [form, setForm]                   = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors]               = useState<Partial<FormState & { general: string }>>({});
  const [isPending, startTransition]      = useTransition();
  const [, startSearch]                   = useTransition();
  const debounceRef                       = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tipo de salida
  const [tipoSalida, setTipoSalida]                   = useState<TipoSalidaMovimiento>("uso_comunitario");

  // Margen de precio para ventas
  const [modoMargen, setModoMargen]     = useState<ModoMargen>("sin_margen");
  const [margenCustom, setMargenCustom] = useState("");

  // Proveedores con stock disponible
  const [proveedoresDisponibles, setProveedoresDisp]  = useState<ProveedorEntrada[]>([]);
  const [cargandoProveedores, setCargandoProveedores] = useState(false);
  const [proveedorFiltro, setProveedorFiltro]         = useState("");

  // Desglose: proveedor → cantidad solicitada en esta salida
  const [cantPorProveedor, setCantPorProv]            = useState<Record<string, number>>({});
  // Stock sin proveedor atribuido (existencias iniciales o pre-FIFO)
  const [cantSinAtribuir, setCantSinAtribuir]         = useState(0);

  // ── IMPORTANTE: useCallback debe ir ANTES del return condicional ──────────
  const handleSearch = useCallback(
    (q: string) => {
      setSearchQuery(q);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (q.trim().length < 1) {
        setSearchResults([]);
        return;
      }

      debounceRef.current = setTimeout(() => {
        startSearch(() => {
          const lower = q.toLowerCase();
          const found = materiales.filter(
            (m) =>
              m.nombre.toLowerCase().includes(lower) ||
              m.codigo.toLowerCase().includes(lower)
          );
          setSearchResults(found.slice(0, 8));
        });
      }, 150);
    },
    [materiales]
  );

  if (!open) return null;

  // ── Helpers ────────────────────────────────────────────────────────────────

  function set(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function resetTodo() {
    setStep("search");
    setSearchQuery("");
    setSearchResults([]);
    setSelected(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setTipoSalida("uso_comunitario");
    setModoMargen("sin_margen");
    setMargenCustom("");
    setProveedoresDisp([]);
    setCantPorProv({});
    setCantSinAtribuir(0);
    setProveedorFiltro("");
  }

  function handleClose() {
    if (isPending) return;
    resetTodo();
    onClose();
  }

  function handleSelectMaterial(m: Material) {
    setSelected(m);
    setStep("form");
    setForm(EMPTY_FORM);
    setErrors({});
    setTipoSalida("uso_comunitario");
    setCantPorProv({});
    setCantSinAtribuir(0);
    setProveedoresDisp([]);
    setProveedorFiltro("");

    setCargandoProveedores(true);
    obtenerProveedoresMaterial(m.id)
      .then((lista) => setProveedoresDisp(lista))
      .finally(() => setCargandoProveedores(false));
  }

  function handleTipoSalidaChange(tipo: TipoSalidaMovimiento) {
    setTipoSalida(tipo);
    if (tipo === "venta") {
      setForm((prev) => ({ ...prev, motivo: "venta_directa" }));
      setErrors((prev) => ({ ...prev, motivo: undefined }));
    } else {
      setForm((prev) => ({
        ...prev,
        motivo: prev.motivo === "venta_directa" ? "" : prev.motivo,
      }));
    }
  }

  function setCantidadProveedor(proveedor: string, valor: number) {
    const prov         = proveedoresDisponibles.find((p) => p.proveedor === proveedor);
    const maxLote      = prov?.cantidad_restante ?? 0;
    // Cuánto ya se tiene asignado al resto (otros proveedores + sin-proveedor)
    const otrosTotal   = Object.entries(cantPorProveedor)
      .filter(([k]) => k !== proveedor)
      .reduce((s, [, v]) => s + v, 0) + cantSinAtribuir;
    // Nunca exceder las existencias reales del material
    const maxReal      = Math.max(0, (selected?.existencias ?? 0) - otrosTotal);
    const clamped      = Math.max(0, Math.min(Math.floor(isNaN(valor) ? 0 : valor), Math.min(maxLote, maxReal)));
    setCantPorProv((prev) => ({ ...prev, [proveedor]: clamped }));
    setErrors((prev) => ({ ...prev, general: undefined }));
  }

  // ── Validación ─────────────────────────────────────────────────────────────

  function validateForm(): boolean {
    const e: Partial<FormState & { general: string }> = {};
    const hayProveedores = proveedoresDisponibles.length > 0;

    if (hayProveedores) {
      const totalProveedoresStock = proveedoresDisponibles.reduce((s, p) => s + p.cantidad_restante, 0);
      const sinAtribuirDisp = Math.max(0, (selected?.existencias ?? 0) - totalProveedoresStock);
      const totalSolicitado = Object.values(cantPorProveedor).reduce((s, n) => s + n, 0) + cantSinAtribuir;

      if (totalSolicitado < 1) {
        e.general = "Ingresa al menos 1 unidad en la distribución.";
      } else {
        for (const p of proveedoresDisponibles) {
          const qty = cantPorProveedor[p.proveedor] ?? 0;
          if (qty > p.cantidad_restante) {
            e.general = `${p.proveedor}: solo hay ${p.cantidad_restante} unidades disponibles.`;
            break;
          }
        }
        if (!e.general && cantSinAtribuir > sinAtribuirDisp) {
          e.general = `Solo hay ${sinAtribuirDisp} unidades sin proveedor asignado.`;
        }
      }
    } else {
      const qty = parseInt(form.cantidad, 10);
      if (!form.cantidad || isNaN(qty) || qty < 1)
        e.cantidad = "Ingresa una cantidad válida (mínimo 1)";
      else if (selected && qty > selected.existencias)
        e.cantidad = `Solo hay ${selected.existencias} unidades disponibles`;
    }

    if (tipoSalida === "uso_comunitario" && !form.motivo)
      e.motivo = "Selecciona un motivo";

    if (!form.solicitante.trim())
      e.solicitante = tipoSalida === "venta"
        ? "El nombre del cliente es requerido"
        : "El nombre del solicitante es requerido";

    if (!form.orden_trabajo.trim())
      e.orden_trabajo = tipoSalida === "venta"
        ? "El número de venta / recibo es requerido"
        : "La orden de trabajo es requerida";

    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function handleVerResumen(e: React.FormEvent) {
    e.preventDefault();
    if (validateForm()) setStep("summary");
  }

  // ── Confirmación y guardado ────────────────────────────────────────────────

  function handleConfirm() {
    if (!selected) return;

    const hayProveedores = proveedoresDisponibles.length > 0;
    const desglose = Object.entries(cantPorProveedor)
      .filter(([, qty]) => qty > 0)
      .map(([proveedor, cantidad]) => ({ proveedor, cantidad }));

    const cantidadTotal = hayProveedores
      ? desglose.reduce((s, d) => s + d.cantidad, 0) + cantSinAtribuir
      : parseInt(form.cantidad, 10);

    // Calcular porcentaje efectivo según modo seleccionado
    const porcentajeEfectivo: number | null =
      tipoSalida !== "venta"
        ? null
        : modoMargen === "diez"
        ? 10
        : modoMargen === "custom"
        ? (parseFloat(margenCustom) || 0)
        : 0;

    // Total a cobrar = suma(costo_i × qty_i) × (1 + margen%)
    // precio_venta_aplicado = total_venta / cantidad (precio unitario promedio para BD)
    let precioVentaAplicado: number | null = null;
    if (tipoSalida === "venta" && porcentajeEfectivo !== null && desglose.length > 0) {
      let costoTotal = 0;
      for (const item of desglose) {
        const prov = proveedoresDisponibles.find((p) => p.proveedor === item.proveedor);
        if (prov?.costo_unitario != null) {
          costoTotal += prov.costo_unitario * item.cantidad;
        }
      }
      if (costoTotal > 0 && cantidadTotal > 0) {
        const totalVenta = costoTotal * (1 + porcentajeEfectivo / 100);
        precioVentaAplicado = Math.round((totalVenta / cantidadTotal) * 100) / 100;
      }
    }

    startTransition(async () => {
      const result = await registrarSalida({
        material_id:           selected.id,
        cantidad:              cantidadTotal,
        motivo:                form.motivo,
        solicitante:           form.solicitante.trim(),
        orden_trabajo:         form.orden_trabajo.trim(),
        observaciones:         form.observaciones.trim() || undefined,
        tipo_salida:           tipoSalida,
        proveedor_origen:      desglose.length === 1 ? desglose[0].proveedor : null,
        precio_venta_aplicado: precioVentaAplicado,
        porcentaje_margen:     porcentajeEfectivo,
        detalle_por_proveedor: desglose.length > 0 ? desglose : undefined,
      });

      if (result.success) {
        notify.success("Salida registrada correctamente");
        resetTodo();
        onSuccess();
      } else if (result.fieldErrors) {
        setErrors({ ...result.fieldErrors as Partial<FormState>, general: result.error });
        setStep("form");
      } else {
        setErrors({ general: result.error ?? "Error al registrar la salida" });
        setStep("form");
      }
    });
  }

  // ── Datos computados ───────────────────────────────────────────────────────

  const hayProveedores       = proveedoresDisponibles.length > 0;
  const totalDesglose        = Object.values(cantPorProveedor).reduce((s, n) => s + n, 0);
  // Stock que existe en materiales.existencias pero NO está en ningún lote de entradas_material
  const totalProveedoresStock = proveedoresDisponibles.reduce((s, p) => s + p.cantidad_restante, 0);
  const sinAtribuirDisponible = selected
    ? Math.max(0, selected.existencias - totalProveedoresStock)
    : 0;
  // Cap real para sin-proveedor: también restamos lo ya asignado a proveedores nombrados
  const capSinAtribuir = Math.min(
    sinAtribuirDisponible,
    Math.max(0, (selected?.existencias ?? 0) - totalDesglose)
  );
  const cantidadEfectiva = hayProveedores
    ? totalDesglose + cantSinAtribuir
    : (parseInt(form.cantidad, 10) || 0);
  const despues      = selected ? selected.existencias - cantidadEfectiva : 0;
  const estadoDespues = selected ? getEstadoStock(despues, selected.stock_minimo) : "optimo";

  const desgloseFinal = Object.entries(cantPorProveedor)
    .filter(([, qty]) => qty > 0)
    .map(([proveedor, cantidad]) => ({ proveedor, cantidad }));

  // Porcentaje efectivo seleccionado
  const porcentajeEfectivo =
    tipoSalida !== "venta"
      ? null
      : modoMargen === "diez"
      ? 10
      : modoMargen === "custom"
      ? (parseFloat(margenCustom) || 0)
      : 0;

  // Costo TOTAL del desglose: suma de (costo_unitario × cantidad) por proveedor
  const costoTotalDesglose = (() => {
    if (desgloseFinal.length === 0) return null;
    let sumC = 0, hayAlgunCosto = false;
    for (const item of desgloseFinal) {
      const prov = proveedoresDisponibles.find((p) => p.proveedor === item.proveedor);
      if (prov?.costo_unitario != null) {
        sumC += prov.costo_unitario * item.cantidad;
        hayAlgunCosto = true;
      }
    }
    return hayAlgunCosto ? sumC : null;
  })();

  // Total a cobrar = costo total × (1 + margen%)
  const totalVentaResumen =
    tipoSalida === "venta" && costoTotalDesglose !== null && porcentajeEfectivo !== null
      ? Math.round(costoTotalDesglose * (1 + porcentajeEfectivo / 100) * 100) / 100
      : null;

  const proveedoresFiltrados = proveedoresDisponibles.filter((p) =>
    !proveedorFiltro.trim() ||
    p.proveedor.toLowerCase().includes(proveedorFiltro.toLowerCase())
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  const salidaTitle = step === "search" ? "Registrar Salida" : step === "form" ? "Datos de la Salida" : "Confirmar Salida";
  const salidaSubtitle = step === "search" ? "Paso 1 de 3 — Selecciona el material a retirar" : step === "form" ? "Paso 2 de 3 — Completa los datos de la solicitud" : "Paso 3 de 3 — Revisa y confirma antes de guardar";

  return (
    <ModalBackdrop>
      <ModalPanel size="xl">
        <ModalAccentBar />
        <ModalHeader
          icon="output"
          title={salidaTitle}
          subtitle={salidaSubtitle}
          onClose={handleClose}
          disabled={isPending}
        />
        <StepProgress
          steps={[
            { key: "search" as const,  label: "Buscar" },
            { key: "form" as const,    label: "Datos" },
            { key: "summary" as const, label: "Confirmar" },
          ]}
          currentStep={step}
        />

        {/* ── Step 1: Búsqueda de material ─────────────────────────────── */}
        {step === "search" && (
          <div className="px-6 py-5 space-y-4">

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 px-4 py-3">
              <span className="material-symbols-outlined text-[18px] text-slate-400 mt-0.5 shrink-0">search</span>
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Busca el material</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Escribe el nombre o código del material que deseas retirar del inventario.
                </p>
              </div>
            </div>

            <div>
              <Label htmlFor="s-busqueda">Nombre o código del material</Label>
              <div className="relative mt-1">
                <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
                <Input
                  id="s-busqueda"
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Ej. Tubería PVC, TUB-PVC-4..."
                  className="pl-9"
                  autoFocus
                />
              </div>
            </div>

            {searchQuery.trim().length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                {searchResults.length === 0 ? (
                  <div className="flex flex-col items-center py-8 text-center">
                    <span className="material-symbols-outlined text-[32px] text-slate-300 dark:text-slate-600 mb-2">inventory_2</span>
                    <p className="text-sm text-slate-400">No se encontraron materiales con ese nombre o código.</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {searchResults.map((m) => {
                      const estado = getEstadoStock(m.existencias, m.stock_minimo);
                      return (
                        <li key={m.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectMaterial(m)}
                            className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">{m.codigo}</span>
                                <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{m.nombre}</span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-400">
                                {CATEGORIA_LABELS[m.categoria]} · {UNIDAD_LABELS[m.unidad_medida]}
                                {m.ubicacion && ` · ${m.ubicacion}`}
                              </p>
                            </div>
                            <div className="ml-3 flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <p className="text-sm font-bold text-slate-900 dark:text-white">{m.existencias}</p>
                                <p className="text-xs text-slate-400">{UNIDAD_ABREV[m.unidad_medida]}</p>
                              </div>
                              <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-medium ${ESTADO_STOCK_COLORS[estado]}`}>
                                {estado === "optimo" ? "Óptimo" : estado === "minimo" ? "Mínimo" : "Crítico"}
                              </span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {searchQuery.trim().length === 0 && (
              <p className="text-center text-sm text-slate-400 py-2">Escribe al menos un carácter para buscar.</p>
            )}

            <ModalFooter>
              <Button type="button" variant="outline" onClick={handleClose}>Cancelar</Button>
            </ModalFooter>
          </div>
        )}

        {/* ── Step 2: Formulario de salida ─────────────────────────────── */}
        {step === "form" && selected && (
          <form onSubmit={handleVerResumen} className="px-4 sm:px-6 py-4 sm:py-5 space-y-5">

            {/* Material seleccionado */}
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/30 px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px] text-amber-600 dark:text-amber-400">inventory_2</span>
                  <div>
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">Material seleccionado</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{selected.nombre}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{selected.codigo} · {CATEGORIA_LABELS[selected.categoria]}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">{selected.existencias}</p>
                  <p className="text-xs text-slate-400">disponibles</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setSelected(null); setStep("search"); }}
                className="mt-2 text-xs text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)] hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[13px]">arrow_back</span>
                Cambiar material
              </button>
            </div>

            {/* Error general */}
            {errors.general && <Alert variant="error">{errors.general}</Alert>}

            {/* ── Tipo de salida ─────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-slate-500">swap_horiz</span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tipo de salida</p>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">¿Este material se vende o se usa para la comunidad?</p>
              </div>
              <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-white/[0.06]">
                {(["uso_comunitario", "venta"] as TipoSalidaMovimiento[]).map((tipo) => {
                  const activo = tipoSalida === tipo;
                  const icon   = tipo === "venta" ? "sell" : "groups";
                  const color  = tipo === "venta" ? "sky" : "violet";
                  return (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => handleTipoSalidaChange(tipo)}
                      className={`flex flex-col items-center gap-1.5 px-4 py-3 transition-colors ${
                        activo
                          ? tipo === "venta" ? "bg-sky-50 dark:bg-sky-950/20" : "bg-violet-50 dark:bg-violet-950/20"
                          : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                      }`}
                    >
                      <span className={`material-symbols-outlined text-[22px] ${
                        activo
                          ? color === "sky" ? "text-sky-600 dark:text-sky-400" : "text-violet-600 dark:text-violet-400"
                          : "text-slate-400"
                      }`}>{icon}</span>
                      <p className={`text-xs font-medium ${
                        activo
                          ? color === "sky" ? "text-sky-700 dark:text-sky-300" : "text-violet-700 dark:text-violet-300"
                          : "text-slate-600 dark:text-slate-400"
                      }`}>{TIPO_SALIDA_LABELS[tipo]}</p>
                      <p className="text-[10px] text-slate-400 text-center leading-tight">
                        {tipo === "venta" ? "Se cobra al precio de venta" : "Sin cobro para la comunidad"}
                      </p>
                      {activo && (
                        <span className={`h-1 w-6 rounded-full block ${color === "sky" ? "bg-sky-500" : "bg-violet-500"}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ── Distribución por proveedor ─────────────────────────────── */}
            <SectionDivider
              icon="local_shipping"
              label="Distribución por proveedor"
              description="Indica cuántas unidades se toman de cada proveedor"
            />

            {cargandoProveedores ? (
              <div className="flex items-center gap-2 py-2 text-xs text-slate-400">
                <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
                Cargando proveedores...
              </div>
            ) : !hayProveedores ? (
              /* Sin proveedores registrados: entrada de cantidad directa */
              <div>
                <div className="mb-3 flex items-start gap-2 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 px-3 py-2.5">
                  <span className="material-symbols-outlined text-[15px] text-slate-400 mt-0.5 shrink-0">info</span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No hay entradas con proveedor registrado. Ingresa la cantidad total a retirar.
                  </p>
                </div>
                <Label htmlFor="s-cantidad">Unidades a retirar</Label>
                <div className="relative mt-1">
                  <Input
                    id="s-cantidad"
                    type="number"
                    min={1}
                    max={selected.existencias}
                    value={form.cantidad}
                    onChange={(e) => set("cantidad", e.target.value)}
                    placeholder="0"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                    {UNIDAD_ABREV[selected.unidad_medida]} · máx. {selected.existencias}
                  </span>
                </div>
                {errors.cantidad && <p className="mt-1 text-xs text-red-500">{errors.cantidad}</p>}
              </div>
            ) : (
              /* Con proveedores: desglose por proveedor */
              <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">

                {/* Buscador — solo si hay más de 3 proveedores */}
                {proveedoresDisponibles.length > 3 && (
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-white/[0.06] bg-slate-50 dark:bg-white/[0.02]">
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-[14px] text-slate-400 pointer-events-none">search</span>
                      <input
                        type="text"
                        value={proveedorFiltro}
                        onChange={(e) => setProveedorFiltro(e.target.value)}
                        placeholder="Buscar proveedor..."
                        className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[var(--panel-bg)] pl-8 pr-7 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 transition-colors"
                      />
                      {proveedorFiltro && (
                        <button type="button" onClick={() => setProveedorFiltro("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                          <span className="material-symbols-outlined text-[14px]">close</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Filas por proveedor — scrollable */}
                <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-56 overflow-y-auto overscroll-contain">
                  {proveedoresFiltrados.map((p) => {
                    const qty        = cantPorProveedor[p.proveedor] ?? 0;
                    const sinStock   = p.cantidad_restante === 0;
                    // Cap: no se puede asignar más que las existencias reales menos lo ya asignado a otros
                    const otrosTotal = Object.entries(cantPorProveedor)
                      .filter(([k]) => k !== p.proveedor)
                      .reduce((s, [, v]) => s + v, 0) + cantSinAtribuir;
                    const maxEsteProveedor = Math.min(
                      p.cantidad_restante,
                      Math.max(0, (selected?.existencias ?? 0) - otrosTotal)
                    );
                    return (
                      <div
                        key={p.proveedor}
                        className={`flex items-center gap-3 px-3 py-3 transition-colors ${
                          qty > 0
                            ? "bg-amber-50/60 dark:bg-amber-950/10"
                            : sinStock
                            ? "opacity-50"
                            : ""
                        }`}
                      >
                        {/* Nombre e info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{p.proveedor}</p>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className={`text-[11px] font-medium ${
                              maxEsteProveedor <= 0
                                ? "text-red-500"
                                : maxEsteProveedor <= 5
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-slate-400"
                            }`}>
                              {maxEsteProveedor} {UNIDAD_ABREV[selected.unidad_medida]} disponibles
                            </span>
                            {p.costo_unitario !== null && (
                              <span className="text-[11px] text-slate-400 font-medium">
                                · Costo: ${p.costo_unitario.toFixed(2)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Control −/input/+ */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={sinStock || qty <= 0}
                            onClick={() => setCantidadProveedor(p.proveedor, qty - 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                            </svg>
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={maxEsteProveedor}
                            value={qty === 0 ? "" : qty}
                            disabled={sinStock}
                            onChange={(e) => setCantidadProveedor(p.proveedor, parseInt(e.target.value, 10))}
                            placeholder="0"
                            className={inputNumCls}
                          />
                          <button
                            type="button"
                            disabled={sinStock || qty >= maxEsteProveedor}
                            onClick={() => setCantidadProveedor(p.proveedor, qty + 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {proveedorFiltro.trim() && proveedoresFiltrados.length === 0 && (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Sin resultados para &quot;{proveedorFiltro}&quot;
                    </div>
                  )}

                  {/* Fila especial: stock sin proveedor atribuido */}
                  {sinAtribuirDisponible > 0 && (
                    <div className={`flex items-center gap-3 px-3 py-3 border-t border-dashed border-slate-200 dark:border-white/10 transition-colors ${
                      cantSinAtribuir > 0 ? "bg-slate-50/80 dark:bg-white/[0.04]" : ""
                    }`}>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[14px] text-slate-400">help_outline</span>
                          Sin proveedor asignado
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {sinAtribuirDisponible} {UNIDAD_ABREV[selected.unidad_medida]} · Stock sin lote de entrada registrado
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={cantSinAtribuir <= 0}
                          onClick={() => setCantSinAtribuir(Math.max(0, cantSinAtribuir - 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                          </svg>
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={capSinAtribuir}
                          value={cantSinAtribuir === 0 ? "" : cantSinAtribuir}
                          onChange={(e) => {
                            const v = parseInt(e.target.value, 10);
                            setCantSinAtribuir(Math.max(0, Math.min(isNaN(v) ? 0 : v, capSinAtribuir)));
                          }}
                          placeholder="0"
                          className={inputNumCls}
                        />
                        <button
                          type="button"
                          disabled={cantSinAtribuir >= capSinAtribuir}
                          onClick={() => setCantSinAtribuir(Math.min(capSinAtribuir, cantSinAtribuir + 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Total acumulado */}
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02]">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Total a retirar</span>
                  <div className="flex items-center gap-2">
                    <span className={`text-lg font-bold ${
                      totalDesglose > 0 ? "text-slate-900 dark:text-white" : "text-slate-300 dark:text-slate-600"
                    }`}>
                      {totalDesglose}
                    </span>
                    <span className="text-xs text-slate-400">{UNIDAD_ABREV[selected.unidad_medida]}</span>
                  </div>
                </div>
              </div>
            )}

            {/* ── Precio de venta — solo cuando es venta ─────────────────── */}
            {tipoSalida === "venta" && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-slate-500">sell</span>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Precio de venta
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Elige si se cobra al costo de compra o con un porcentaje adicional.
                  </p>
                </div>
                <div className="px-4 py-3 space-y-2">
                  {/* Sin margen */}
                  <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    modoMargen === "sin_margen"
                      ? "border-cyan-400 bg-cyan-50 dark:bg-cyan-950/20"
                      : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <input type="radio" name="s-margen" value="sin_margen"
                        checked={modoMargen === "sin_margen"}
                        onChange={() => setModoMargen("sin_margen")}
                        className="accent-cyan-500" />
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Al costo (0%)</p>
                        <p className="text-xs text-slate-400">Se cobra el mismo precio de compra, sin margen</p>
                      </div>
                    </div>
                    {costoTotalDesglose !== null && (
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                          ${costoTotalDesglose.toFixed(2)}
                        </p>
                        <p className="text-[10px] text-slate-400">total</p>
                      </div>
                    )}
                  </label>

                  {/* +10% */}
                  <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    modoMargen === "diez"
                      ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <input type="radio" name="s-margen" value="diez"
                        checked={modoMargen === "diez"}
                        onChange={() => setModoMargen("diez")}
                        className="accent-emerald-500" />
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Con margen del 10%</p>
                        <span className="rounded-md bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">+10%</span>
                      </div>
                    </div>
                    {costoTotalDesglose !== null && (
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          ${(costoTotalDesglose * 1.1).toFixed(2)}
                        </p>
                        <p className="text-[10px] text-slate-400">total</p>
                      </div>
                    )}
                  </label>

                  {/* Porcentaje personalizado */}
                  <label className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    modoMargen === "custom"
                      ? "border-violet-400 bg-violet-50 dark:bg-violet-950/20"
                      : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}>
                    <input type="radio" name="s-margen" value="custom"
                      checked={modoMargen === "custom"}
                      onChange={() => setModoMargen("custom")}
                      className="accent-violet-500 shrink-0" />
                    <div className="flex items-center gap-2 flex-1 flex-wrap">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Porcentaje personalizado</p>
                      {modoMargen === "custom" && (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <Input
                            type="number"
                            min="0"
                            step="0.5"
                            value={margenCustom}
                            onChange={(e) => setMargenCustom(e.target.value)}
                            placeholder="0"
                            className="w-20 text-right"
                            onClick={(e) => e.preventDefault()}
                          />
                          <span className="text-sm text-slate-500">%</span>
                          {costoTotalDesglose !== null && margenCustom && (
                            <div className="text-right shrink-0 ml-1">
                              <p className="text-sm font-bold text-violet-700 dark:text-violet-400">
                                ${(costoTotalDesglose * (1 + (parseFloat(margenCustom) || 0) / 100)).toFixed(2)}
                              </p>
                              <p className="text-[10px] text-slate-400">total</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* ── Datos de la solicitud / venta ──────────────────────────── */}
            <SectionDivider
              icon="assignment"
              label={tipoSalida === "venta" ? "Datos de la venta" : "Datos de la solicitud"}
              description={tipoSalida === "venta"
                ? "Información del cliente y número de venta"
                : "Información del solicitante y la orden de trabajo asociada"}
            />

            {tipoSalida === "uso_comunitario" && (
              <div>
                <Label htmlFor="s-motivo">Motivo de salida</Label>
                <Select
                  id="s-motivo"
                  value={form.motivo}
                  onChange={(e) => set("motivo", e.target.value)}
                  className="mt-1"
                  error={errors.motivo}
                >
                  <option value="">Selecciona un motivo...</option>
                  {MOTIVOS_SALIDA.filter((m) => m !== "venta_directa").map((m) => (
                    <option key={m} value={m}>{MOTIVO_LABELS[m]}</option>
                  ))}
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="s-solicitante">
                  {tipoSalida === "venta" ? "Nombre del cliente" : "Nombre del solicitante"}
                </Label>
                <Input
                  id="s-solicitante"
                  value={form.solicitante}
                  onChange={(e) => set("solicitante", e.target.value)}
                  placeholder={tipoSalida === "venta" ? "Nombre del cliente" : "Nombre completo"}
                  className="mt-1"
                />
                {errors.solicitante && <p className="mt-1 text-xs text-red-500">{errors.solicitante}</p>}
              </div>

              <div>
                <Label htmlFor="s-orden">
                  {tipoSalida === "venta" ? "No. de venta / Recibo" : "Orden de trabajo / Folio"}
                </Label>
                <Input
                  id="s-orden"
                  value={form.orden_trabajo}
                  onChange={(e) => set("orden_trabajo", e.target.value)}
                  placeholder={tipoSalida === "venta" ? "Ej. VTA-2024-001" : "Ej. OT-2024-001"}
                  className="mt-1"
                />
                {errors.orden_trabajo && <p className="mt-1 text-xs text-red-500">{errors.orden_trabajo}</p>}
              </div>
            </div>

            <SectionDivider
              icon="comment"
              label="Observaciones"
              description="Notas adicionales sobre la salida (opcional)"
            />

            <div>
              <Textarea
                id="s-obs"
                value={form.observaciones}
                onChange={(e) => set("observaciones", e.target.value)}
                placeholder="Información adicional relevante para el registro..."
                rows={2}
              />
            </div>

            <ModalFooter>
              <Button type="button" variant="outline" onClick={() => setStep("search")}>← Atrás</Button>
              <Button type="submit">Ver resumen →</Button>
            </ModalFooter>
          </form>
        )}

        {/* ── Step 3: Resumen / Confirmación ───────────────────────────── */}
        {step === "summary" && selected && (
          <div className="px-6 py-5 space-y-4">

            {/* Banner de impacto */}
            {tipoSalida === "venta" ? (
              <div className="flex items-start gap-3 rounded-xl bg-sky-50 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800/30 px-4 py-3">
                <span className="material-symbols-outlined text-[18px] text-sky-600 dark:text-sky-400 mt-0.5 shrink-0">sell</span>
                <p className="text-sm text-sky-700 dark:text-sky-300">
                  Se registrará una <strong>venta de {cantidadEfectiva} unidades</strong> de{" "}
                  <strong>{selected.nombre}</strong> y se descontará del inventario.
                </p>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/30 px-4 py-3">
                <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">warning</span>
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  Esta acción <strong>descontará {cantidadEfectiva} unidades</strong> del inventario de{" "}
                  <strong>{selected.nombre}</strong>. Verifica los datos antes de confirmar.
                </p>
              </div>
            )}

            {/* Bloque de resumen */}
            <div className="rounded-xl border border-slate-100 dark:border-white/[0.06] divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">

              {/* Material */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Material</p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{selected.nombre}</p>
                    <p className="text-xs text-slate-500 font-mono">{selected.codigo} · {CATEGORIA_LABELS[selected.categoria]}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Unidad</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{UNIDAD_LABELS[selected.unidad_medida]}</p>
                  </div>
                </div>
              </div>

              {/* Desglose por proveedor */}
              {desgloseFinal.length > 0 && (
                <div className="px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Desglose por proveedor</p>
                  <div className="space-y-1.5">
                    {desgloseFinal.map((item) => {
                      const prov = proveedoresDisponibles.find((p) => p.proveedor === item.proveedor);
                      return (
                        <div key={item.proveedor} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[13px] text-slate-400">local_shipping</span>
                            <span className="text-sm text-slate-700 dark:text-slate-300">{item.proveedor}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            {tipoSalida === "venta" && prov?.costo_unitario != null && (
                              <span className="text-xs text-slate-400">costo ${prov.costo_unitario.toFixed(2)}/u</span>
                            )}
                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                              {item.cantidad} {UNIDAD_ABREV[selected.unidad_medida]}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {/* Precio de venta aplicado */}
                  {tipoSalida === "venta" && (
                    <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.06] space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-400">Costo total (compra)</span>
                        <span className="text-sm text-slate-600 dark:text-slate-300">
                          {costoTotalDesglose !== null ? `$${costoTotalDesglose.toFixed(2)}` : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-400">Margen aplicado</span>
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          porcentajeEfectivo === 0
                            ? "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                        }`}>
                          +{porcentajeEfectivo ?? 0}%
                        </span>
                      </div>
                      {totalVentaResumen !== null && (
                        <div className="flex items-center justify-between pt-1 border-t border-dashed border-slate-200 dark:border-white/10">
                          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Total a cobrar</span>
                          <span className="text-base font-bold text-sky-700 dark:text-sky-400">
                            ${totalVentaResumen.toFixed(2)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Impacto en inventario */}
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-3">Impacto en inventario</p>
                <div className="flex items-center gap-3">
                  <div className="flex-1 rounded-lg bg-slate-100 dark:bg-white/5 px-3 py-2 text-center">
                    <p className="text-xs text-slate-400">Existencias actuales</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">{selected.existencias}</p>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-red-500 font-bold text-sm">− {cantidadEfectiva}</span>
                    <svg className="mt-1 h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </div>
                  <div className={`flex-1 rounded-lg px-3 py-2 text-center ${
                    despues <= 0 ? "bg-red-50 dark:bg-red-950/30" :
                    despues <= selected.stock_minimo ? "bg-amber-50 dark:bg-amber-950/20" :
                    "bg-emerald-50 dark:bg-emerald-950/20"
                  }`}>
                    <p className="text-xs text-slate-400">Quedarán</p>
                    <p className={`text-xl font-bold ${
                      despues <= 0 ? "text-red-600 dark:text-red-400" :
                      despues <= selected.stock_minimo ? "text-amber-600 dark:text-amber-400" :
                      "text-emerald-600 dark:text-emerald-400"
                    }`}>{despues}</p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-end gap-2">
                  <span className="text-xs text-slate-400">Estado después:</span>
                  <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-medium ${ESTADO_STOCK_COLORS[estadoDespues]}`}>
                    {estadoDespues === "optimo" ? "Óptimo" : estadoDespues === "minimo" ? "Mínimo" : "Crítico"}
                  </span>
                </div>
              </div>

              {/* Datos de la solicitud */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">
                  {tipoSalida === "venta" ? "Venta" : "Solicitud"}
                </p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div>
                    <p className="text-xs text-slate-400">Tipo de salida</p>
                    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${TIPO_SALIDA_COLORS[tipoSalida]}`}>
                      {TIPO_SALIDA_LABELS[tipoSalida]}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Motivo</p>
                    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${MOTIVO_COLORS[form.motivo as MotivoSalida]}`}>
                      {MOTIVO_LABELS[form.motivo as MotivoSalida]}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">{tipoSalida === "venta" ? "No. de venta / Recibo" : "Orden / Folio"}</p>
                    <p className="text-sm font-mono font-medium text-slate-800 dark:text-slate-200">{form.orden_trabajo}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">{tipoSalida === "venta" ? "Cliente" : "Solicitante"}</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{form.solicitante}</p>
                  </div>
                  {form.observaciones && (
                    <div className="col-span-2">
                      <p className="text-xs text-slate-400">Observaciones</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{form.observaciones}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <ModalFooter>
              <Button type="button" variant="outline" onClick={() => setStep("form")} disabled={isPending}>
                ← Editar
              </Button>
              <Button onClick={handleConfirm} isLoading={isPending}>
                Confirmar salida
              </Button>
            </ModalFooter>
          </div>
        )}
      </ModalPanel>
    </ModalBackdrop>
  );
}
