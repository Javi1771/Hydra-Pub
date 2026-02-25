"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registrarEntrada, obtenerProveedoresPrevios } from "./actions";
import { notify } from "@/lib/notify";
import {
  CATEGORIA_LABELS,
  UNIDAD_LABELS,
  UNIDAD_ABREV,
  ESTADO_STOCK_COLORS,
  getEstadoStock,
  type Material,
  type ProveedorEntrada,
} from "@/types/almacen";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface FormState {
  cantidad:       string;
  proveedor:      string;
  costo_unitario: string;
  observaciones:  string;
}

const EMPTY_FORM: FormState = {
  cantidad:       "",
  proveedor:      "",
  costo_unitario: "",
  observaciones:  "",
};

interface Props {
  open:       boolean;
  onClose:    () => void;
  onSuccess:  () => void;
  materiales: Material[];
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const textareaCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 " +
  "transition-colors resize-none disabled:opacity-50";

// ─── Sub-componente: separador de sección ─────────────────────────────────────

function SectionDivider({
  icon,
  label,
  description,
}: {
  icon: string;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-start gap-3 pt-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-white/[0.06] mt-0.5">
        <span className="material-symbols-outlined text-[15px] text-slate-500 dark:text-slate-400">
          {icon}
        </span>
      </div>
      <div className="flex-1 border-b border-slate-100 dark:border-white/[0.06] pb-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </p>
        {description && (
          <p className="mt-0.5 text-xs text-slate-400">{description}</p>
        )}
      </div>
    </div>
  );
}

// ─── Componente ───────────────────────────────────────────────────────────────

export default function RegistrarEntradaModal({
  open,
  onClose,
  onSuccess,
  materiales,
}: Props) {
  const [step, setStep]                   = useState<"search" | "form" | "summary">("search");
  const [searchQuery, setSearchQuery]     = useState("");
  const [searchResults, setSearchResults] = useState<Material[]>([]);
  const [selected, setSelected]           = useState<Material | null>(null);
  const [form, setForm]                   = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors]               = useState<Partial<FormState & { general: string }>>({});
  const [isPending, startTransition]      = useTransition();
  const [, startSearch]                   = useTransition();
  const debounceRef                       = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Precio de venta: "costo" = sin margen, "margen_10" = +10%
  const [opcionPrecio, setOpcionPrecio]           = useState<"costo" | "margen_10">("costo");

  // Proveedores que ya han surtido este material (cargados al seleccionar material)
  const [proveedoresExistentes, setProveedoresExistentes] = useState<ProveedorEntrada[]>([]);
  const [cargandoProveedores, setCargandoProveedores]     = useState(false);
  // Último precio del proveedor seleccionado — para detectar cambio de precio
  const [precioRef, setPrecioRef] = useState<{ costo: number | null; venta: number | null } | null>(null);

  // Cargar proveedores cada vez que cambia el material seleccionado
  // useEffect ANTES del return condicional (regla de hooks)
  useEffect(() => {
    if (!selected) {
      setProveedoresExistentes([]);
      setCargandoProveedores(false);
      return;
    }

    let active = true;
    setCargandoProveedores(true);

    obtenerProveedoresPrevios(selected.id)
      .then((provs) => { if (active) setProveedoresExistentes(provs); })
      .catch(() =>    { if (active) setProveedoresExistentes([]); })
      .finally(() =>  { if (active) setCargandoProveedores(false); });

    return () => { active = false; };
  }, [selected?.id]); // dependencia primitiva — evita re-renders innecesarios

  // IMPORTANTE: useCallback debe ir ANTES del return condicional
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

  function handleClose() {
    if (isPending) return;
    setStep("search");
    setSearchQuery("");
    setSearchResults([]);
    setSelected(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setOpcionPrecio("costo");
    setProveedoresExistentes([]);
    setPrecioRef(null);
    onClose();
  }

  function handleSelectMaterial(m: Material) {
    setSelected(m); // dispara el useEffect que carga los proveedores
    setStep("form");
    setForm(EMPTY_FORM);
    setErrors({});
    setOpcionPrecio("costo");
    setPrecioRef(null);
  }

  /** Al hacer clic en una tarjeta de proveedor existente: pre-llena nombre y precio */
  function handleSeleccionarProveedor(p: ProveedorEntrada) {
    // Si ya estaba seleccionado, deseleccionar
    if (form.proveedor.trim() === p.proveedor) {
      set("proveedor", "");
      set("costo_unitario", "");
      setPrecioRef(null);
      return;
    }
    set("proveedor", p.proveedor);
    set("costo_unitario", p.costo_unitario !== null ? String(p.costo_unitario) : "");
    setPrecioRef({ costo: p.costo_unitario, venta: p.precio_venta });
    // Inferir opcionPrecio del último lote del proveedor
    if (p.costo_unitario !== null && p.precio_venta !== null) {
      const ratio = p.precio_venta / p.costo_unitario;
      setOpcionPrecio(Math.abs(ratio - 1.1) < 0.005 ? "margen_10" : "costo");
    } else {
      setOpcionPrecio("costo");
    }
  }

  // ── Validación del formulario de entrada ───────────────────────────────────

  function validateForm(): boolean {
    const e: Partial<FormState & { general: string }> = {};
    const qty = parseInt(form.cantidad, 10);

    if (!form.cantidad || isNaN(qty) || qty < 1)
      e.cantidad = "Ingresa una cantidad válida (mínimo 1)";

    if (form.costo_unitario.trim()) {
      const costo = parseFloat(form.costo_unitario);
      if (isNaN(costo) || costo < 0)
        e.costo_unitario = "El costo debe ser un número positivo";
    }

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

    const costoUnitario = form.costo_unitario.trim()
      ? parseFloat(form.costo_unitario)
      : undefined;

    const costoNum = costoUnitario ?? null;
    const precioVenta =
      costoNum !== null
        ? opcionPrecio === "margen_10"
          ? Math.round(costoNum * 1.1 * 100) / 100
          : costoNum
        : null;

    startTransition(async () => {
      const result = await registrarEntrada({
        material_id:    selected.id,
        cantidad:       parseInt(form.cantidad, 10),
        proveedor:      form.proveedor.trim() || undefined,
        costo_unitario: costoUnitario,
        precio_venta:   precioVenta,
        observaciones:  form.observaciones.trim() || undefined,
      });

      if (result.success) {
        notify.success("Entrada registrada correctamente");
        handleClose();
        onSuccess();
      } else if (result.fieldErrors) {
        setErrors({ ...(result.fieldErrors as Partial<FormState>), general: result.error });
        setStep("form");
      } else {
        setErrors({ general: result.error ?? "Error al registrar la entrada" });
        setStep("form");
      }
    });
  }

  // ── Datos computados ───────────────────────────────────────────────────────

  const qty           = parseInt(form.cantidad, 10) || 0;
  const despues       = selected ? selected.existencias + qty : 0;
  const estadoDespues = selected ? getEstadoStock(despues, selected.stock_minimo) : "optimo";
  const costoUnit     = form.costo_unitario.trim() ? parseFloat(form.costo_unitario) : null;
  const costoTotal    = costoUnit !== null && qty > 0 ? costoUnit * qty : null;

  // Detectar si el costo fue modificado respecto al precio del proveedor seleccionado
  const hayCambioPrecio =
    precioRef !== null &&
    costoUnit !== null &&
    precioRef.costo !== null &&
    Math.abs(costoUnit - precioRef.costo) > 0.001;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm px-4 py-8">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#131c2e] border border-slate-200 dark:border-white/[0.06] shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10">
              <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400">
                input
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {step === "search"
                  ? "Registrar Entrada"
                  : step === "form"
                  ? "Datos del Abastecimiento"
                  : "Confirmar Entrada"}
              </h2>
              <p className="text-xs text-slate-400">
                {step === "search"
                  ? "Paso 1 de 3 — Selecciona el material a abastecer"
                  : step === "form"
                  ? "Paso 2 de 3 — Completa los datos del ingreso"
                  : "Paso 3 de 3 — Revisa y confirma antes de guardar"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isPending}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/8 dark:hover:text-white transition-colors"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ── Step 1: Búsqueda de material ─────────────────────────────── */}
        {step === "search" && (
          <div className="px-6 py-5 space-y-4">

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 px-4 py-3">
              <span className="material-symbols-outlined text-[18px] text-slate-400 mt-0.5 shrink-0">search</span>
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Busca el material</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Escribe el nombre o código del material al que deseas sumar existencias.
                </p>
              </div>
            </div>

            <div>
              <Label htmlFor="e-busqueda">Nombre o código del material</Label>
              <div className="relative mt-1">
                <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
                <Input
                  id="e-busqueda"
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Ej. Tubería PVC, TUB-PVC-4..."
                  className="pl-9"
                  autoFocus
                />
              </div>
            </div>

            {/* Resultados */}
            {searchQuery.trim().length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                {searchResults.length === 0 ? (
                  <div className="flex flex-col items-center py-8 text-center">
                    <span className="material-symbols-outlined text-[32px] text-slate-300 dark:text-slate-600 mb-2">
                      inventory_2
                    </span>
                    <p className="text-sm text-slate-400">
                      No se encontraron materiales con ese nombre o código.
                    </p>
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
                                <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                                  {m.codigo}
                                </span>
                                <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {m.nombre}
                                </span>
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
              <p className="text-center text-sm text-slate-400 py-2">
                Escribe al menos un carácter para buscar.
              </p>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {/* ── Step 2: Formulario de entrada ────────────────────────────── */}
        {step === "form" && selected && (
          <form onSubmit={handleVerResumen} className="px-6 py-5 space-y-5">

            {/* Material seleccionado */}
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/30 px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px] text-emerald-600 dark:text-emerald-400">
                    inventory_2
                  </span>
                  <div>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Material seleccionado</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{selected.nombre}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {selected.codigo} · {CATEGORIA_LABELS[selected.categoria]}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">{selected.existencias}</p>
                  <p className="text-xs text-slate-400">en inventario</p>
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
            {errors.general && (
              <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 px-4 py-3 text-sm text-red-600 dark:text-red-400 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] mt-0.5 shrink-0">error</span>
                {errors.general}
              </div>
            )}

            {/* Sección: Cantidad */}
            <SectionDivider
              icon="numbers"
              label="Cantidad a ingresar"
              description={`Unidades a sumar al inventario actual (${selected.existencias} ${UNIDAD_ABREV[selected.unidad_medida]})`}
            />

            <div>
              <Label htmlFor="e-cantidad">Unidades a ingresar</Label>
              <div className="relative mt-1">
                <Input
                  id="e-cantidad"
                  type="number"
                  min={1}
                  value={form.cantidad}
                  onChange={(e) => set("cantidad", e.target.value)}
                  placeholder="0"
                  autoFocus
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                  {UNIDAD_ABREV[selected.unidad_medida]}
                </span>
              </div>
              {errors.cantidad && <p className="mt-1 text-xs text-red-500">{errors.cantidad}</p>}
            </div>

            {/* Sección: Proveedor y Costo */}
            <SectionDivider
              icon="local_shipping"
              label="Proveedor y costo"
              description="Selecciona un proveedor anterior o escribe uno nuevo"
            />

            {/* ── Tarjetas de proveedores existentes ── */}
            {cargandoProveedores && (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                Cargando proveedores anteriores…
              </div>
            )}

            {!cargandoProveedores && proveedoresExistentes.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Proveedores anteriores
                </p>
                <div className="flex flex-wrap gap-2">
                  {proveedoresExistentes.map((p) => {
                    const isSelected = form.proveedor.trim() === p.proveedor;
                    return (
                      <button
                        key={p.proveedor}
                        type="button"
                        onClick={() => handleSeleccionarProveedor(p)}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? "border-cyan-400 bg-cyan-50 dark:bg-cyan-950/20 ring-1 ring-cyan-400/30"
                            : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                        }`}
                      >
                        <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          {isSelected && (
                            <span className="material-symbols-outlined text-[13px] text-cyan-500">check_circle</span>
                          )}
                          {p.proveedor}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-slate-400">
                          {p.costo_unitario !== null ? (
                            <span>Últ. costo: <strong className="text-slate-600 dark:text-slate-300">${p.costo_unitario.toFixed(2)}</strong></span>
                          ) : (
                            <span>Sin costo registrado</span>
                          )}
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            p.cantidad_restante > 0
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                              : "bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-500"
                          }`}>
                            {p.cantidad_restante > 0 ? `${p.cantidad_restante} en stock` : "Sin stock"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Campos de proveedor y costo */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="e-proveedor">
                  {proveedoresExistentes.length > 0 ? "Proveedor (o escribe uno nuevo)" : "Proveedor"}
                </Label>
                <Input
                  id="e-proveedor"
                  value={form.proveedor}
                  onChange={(e) => {
                    set("proveedor", e.target.value);
                    // Si el usuario escribe manualmente, quitar referencia de precio
                    if (precioRef !== null) setPrecioRef(null);
                  }}
                  placeholder="Nombre del proveedor"
                  className="mt-1"
                />
                {errors.proveedor && <p className="mt-1 text-xs text-red-500">{errors.proveedor}</p>}
              </div>

              <div>
                <Label htmlFor="e-costo">Costo unitario (MXN)</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">$</span>
                  <Input
                    id="e-costo"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.costo_unitario}
                    onChange={(e) => set("costo_unitario", e.target.value)}
                    placeholder="0.00"
                    className="pl-7"
                  />
                </div>
                {errors.costo_unitario && <p className="mt-1 text-xs text-red-500">{errors.costo_unitario}</p>}
              </div>
            </div>

            {/* Aviso de cambio de precio */}
            {hayCambioPrecio && precioRef?.costo !== null && (
              <div className="rounded-lg bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-700/30 px-3 py-2.5 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">
                  price_change
                </span>
                <div className="text-xs text-amber-700 dark:text-amber-300">
                  <p className="font-medium">Cambio de precio detectado</p>
                  <p className="mt-0.5 text-amber-600 dark:text-amber-400">
                    El precio anterior de <strong>{form.proveedor}</strong> era{" "}
                    <strong>${precioRef.costo!.toFixed(2)}</strong>. El nuevo precio aplica{" "}
                    <strong>solo a este lote</strong> — los registros anteriores no cambian.
                  </p>
                </div>
              </div>
            )}

            {/* Precio de venta — solo si se capturó costo */}
            {costoUnit !== null && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-slate-500">sell</span>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Precio de venta
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    ¿A qué precio se venderá este material al momento de la salida?
                  </p>
                </div>
                <div className="px-4 py-3 space-y-2">
                  {/* Opción: Al costo */}
                  <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    opcionPrecio === "costo"
                      ? "border-cyan-400 bg-cyan-50 dark:bg-cyan-950/20"
                      : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="opcion-precio"
                        value="costo"
                        checked={opcionPrecio === "costo"}
                        onChange={() => setOpcionPrecio("costo")}
                        className="accent-cyan-500"
                      />
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Al costo de compra</p>
                        <p className="text-xs text-slate-400">Sin margen de ganancia</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300 shrink-0">
                      ${costoUnit.toFixed(2)}
                    </span>
                  </label>

                  {/* Opción: +10% margen */}
                  <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    opcionPrecio === "margen_10"
                      ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="opcion-precio"
                        value="margen_10"
                        checked={opcionPrecio === "margen_10"}
                        onChange={() => setOpcionPrecio("margen_10")}
                        className="accent-emerald-500"
                      />
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                          Con margen del 10%
                          <span className="ml-2 rounded-md bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            +10%
                          </span>
                        </p>
                        <p className="text-xs text-slate-400">Precio de venta sugerido para recuperar inversión</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      ${(costoUnit * 1.1).toFixed(2)}
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Sección: Observaciones */}
            <SectionDivider
              icon="comment"
              label="Observaciones"
              description="Notas adicionales sobre el abastecimiento (opcional)"
            />

            <div>
              <textarea
                id="e-obs"
                value={form.observaciones}
                onChange={(e) => set("observaciones", e.target.value)}
                placeholder="Información adicional relevante para el registro..."
                rows={2}
                className={textareaCls}
              />
            </div>

            {/* Acciones */}
            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <Button type="button" variant="outline" onClick={() => setStep("search")}>
                ← Atrás
              </Button>
              <Button type="submit">
                Ver resumen →
              </Button>
            </div>
          </form>
        )}

        {/* ── Step 3: Resumen / Confirmación ───────────────────────────── */}
        {step === "summary" && selected && (
          <div className="px-6 py-5 space-y-4">

            {/* Aviso de impacto positivo */}
            <div className="flex items-start gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/30 px-4 py-3">
              <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">
                check_circle
              </span>
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                Esta acción <strong>sumará {form.cantidad} unidades</strong> al inventario de{" "}
                <strong>{selected.nombre}</strong>. Verifica los datos antes de confirmar.
              </p>
            </div>

            {/* Resumen */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">

              {/* Material */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Material</p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{selected.nombre}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {selected.codigo} · {CATEGORIA_LABELS[selected.categoria]}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Unidad</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {UNIDAD_LABELS[selected.unidad_medida]}
                    </p>
                  </div>
                </div>
              </div>

              {/* Impacto en inventario */}
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-3">
                  Impacto en inventario
                </p>
                <div className="flex items-center gap-3">
                  <div className="flex-1 rounded-lg bg-slate-100 dark:bg-white/5 px-3 py-2 text-center">
                    <p className="text-xs text-slate-400">Existencias actuales</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">{selected.existencias}</p>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-emerald-500 font-bold text-sm">+ {form.cantidad}</span>
                    <svg className="mt-1 h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </div>
                  <div className="flex-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-center">
                    <p className="text-xs text-slate-400">Quedarán</p>
                    <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{despues}</p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-end gap-2">
                  <span className="text-xs text-slate-400">Estado después:</span>
                  <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-medium ${ESTADO_STOCK_COLORS[estadoDespues]}`}>
                    {estadoDespues === "optimo" ? "Óptimo" : estadoDespues === "minimo" ? "Mínimo" : "Crítico"}
                  </span>
                </div>
              </div>

              {/* Datos del abastecimiento */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">
                  Abastecimiento
                </p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div>
                    <p className="text-xs text-slate-400">Proveedor</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {form.proveedor.trim() || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Costo unitario</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {costoUnit !== null ? `$${costoUnit.toFixed(2)}` : "—"}
                    </p>
                  </div>
                  {costoTotal !== null && (
                    <div>
                      <p className="text-xs text-slate-400">Costo total</p>
                      <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        ${costoTotal.toFixed(2)}
                      </p>
                    </div>
                  )}
                  {costoUnit !== null && (
                    <div>
                      <p className="text-xs text-slate-400">Precio de venta unitario</p>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                          ${(opcionPrecio === "margen_10" ? costoUnit * 1.1 : costoUnit).toFixed(2)}
                        </p>
                        {opcionPrecio === "margen_10" && (
                          <span className="rounded-md bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            +10% margen
                          </span>
                        )}
                        {hayCambioPrecio && (
                          <span className="rounded-md bg-amber-100 dark:bg-amber-900/30 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                            Nuevo precio
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  {form.observaciones.trim() && (
                    <div className="col-span-2">
                      <p className="text-xs text-slate-400">Observaciones</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{form.observaciones}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Acciones */}
            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <Button type="button" variant="outline" onClick={() => setStep("form")} disabled={isPending}>
                ← Editar
              </Button>
              <Button onClick={handleConfirm} isLoading={isPending}>
                Confirmar entrada
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
