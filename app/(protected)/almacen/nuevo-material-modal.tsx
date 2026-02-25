/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useState, useTransition, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registrarMaterial } from "./actions";
import { notify } from "@/lib/notify";
import {
  CATEGORIAS_MATERIAL,
  CATEGORIA_LABELS,
  UNIDADES_MEDIDA,
  UNIDAD_LABELS,
  CATEGORIA_COLORS,
  ESTADO_STOCK_COLORS,
  getEstadoStock,
} from "@/types/almacen";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface FormState {
  codigo:        string;
  nombre:        string;
  descripcion:   string;
  categoria:     string;
  unidad_medida: string;
  ubicacion:     string;
  proveedor:     string;
  existencias:   string;
  stock_minimo:  string;
  stock_maximo:  string;
  costo_unitario: string;
}

const EMPTY_FORM: FormState = {
  codigo:         "",
  nombre:         "",
  descripcion:    "",
  categoria:      "",
  unidad_medida:  "",
  ubicacion:      "",
  proveedor:      "",
  existencias:    "",
  stock_minimo:   "",
  stock_maximo:   "",
  costo_unitario: "",
};

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

// ─── Estilos compartidos ──────────────────────────────────────────────────────

const selectCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 " +
  "transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

const textareaCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 " +
  "transition-colors resize-none disabled:opacity-50";

// ─── Componente ───────────────────────────────────────────────────────────────

export default function NuevoMaterialModal({ open, onClose, onSuccess }: Props) {
  const [step, setStep]              = useState<"form" | "summary">("form");
  const [form, setForm]              = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors]          = useState<Partial<FormState & { general: string }>>({});
  const [isPending, startTransition] = useTransition();
  const [opcionPrecio, setOpcionPrecio] = useState<"costo" | "margen_10">("costo");

  // Resetear opción de precio si se borra el costo
  useEffect(() => {
    if (!form.costo_unitario.trim()) setOpcionPrecio("costo");
  }, [form.costo_unitario]);

  if (!open) return null;

  // ── Helpers ────────────────────────────────────────────────────────────────

  function set(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function handleClose() {
    if (isPending) return;
    setStep("form");
    setForm(EMPTY_FORM);
    setErrors({});
    setOpcionPrecio("costo");
    onClose();
  }

  // ── Validación local antes del resumen ─────────────────────────────────────

  function validateForm(): boolean {
    const e: Partial<FormState & { general: string }> = {};

    if (!form.codigo.trim())        e.codigo        = "El código es requerido";
    if (!form.nombre.trim())        e.nombre        = "El nombre es requerido";
    if (!form.categoria)            e.categoria     = "Selecciona una categoría";
    if (!form.unidad_medida)        e.unidad_medida = "Selecciona una unidad";

    const ex  = parseInt(form.existencias,  10);
    const min = parseInt(form.stock_minimo, 10);
    const max = parseInt(form.stock_maximo, 10);

    if (form.existencias  === "" || isNaN(ex)  || ex  < 0) e.existencias  = "Ingresa existencias válidas (≥ 0)";
    if (form.stock_minimo === "" || isNaN(min) || min < 0) e.stock_minimo = "Ingresa stock mínimo válido (≥ 0)";
    if (form.stock_maximo === "" || isNaN(max) || max < 0) e.stock_maximo = "Ingresa stock máximo válido (≥ 0)";
    if (!isNaN(min) && !isNaN(max) && max < min)           e.stock_maximo = "Stock máximo debe ser ≥ al mínimo";

    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function handleVerResumen(e: React.FormEvent) {
    e.preventDefault();
    if (validateForm()) setStep("summary");
  }

  // ── Confirmación y guardado ────────────────────────────────────────────────

  function handleConfirm() {
    const costoNum = form.costo_unitario.trim() ? parseFloat(form.costo_unitario) : null;
    const precioVenta =
      costoNum !== null
        ? opcionPrecio === "margen_10"
          ? Math.round(costoNum * 1.1 * 100) / 100
          : costoNum
        : null;

    startTransition(async () => {
      const result = await registrarMaterial({
        codigo:         form.codigo.trim().toUpperCase(),
        nombre:         form.nombre.trim(),
        descripcion:    form.descripcion.trim() || null,
        categoria:      form.categoria,
        unidad_medida:  form.unidad_medida,
        ubicacion:      form.ubicacion.trim() || null,
        proveedor:      form.proveedor.trim() || null,
        existencias:    parseInt(form.existencias,  10),
        stock_minimo:   parseInt(form.stock_minimo, 10),
        stock_maximo:   parseInt(form.stock_maximo, 10),
        costo_unitario: costoNum,
        precio_venta:   precioVenta,
      });

      if (result.success) {
        notify.created("Material");
        handleClose();
        onSuccess();
      } else if (result.fieldErrors) {
        setErrors({ ...result.fieldErrors as Partial<FormState>, general: result.error });
        setStep("form");
      } else {
        setErrors({ general: result.error ?? "Error al guardar" });
        setStep("form");
      }
    });
  }

  // ── Datos computados ───────────────────────────────────────────────────────

  const ex       = parseInt(form.existencias,  10) || 0;
  const min      = parseInt(form.stock_minimo, 10) || 0;
  const estado   = getEstadoStock(ex, min);
  const costoNum = form.costo_unitario.trim() ? parseFloat(form.costo_unitario) : null;
  const costoTotal = costoNum !== null && ex > 0 ? costoNum * ex : null;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm px-4 py-8">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#131c2e] border border-slate-200 dark:border-white/[0.06] shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
              <span className="material-symbols-outlined text-[18px] text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]">
                inventory_2
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {step === "form" ? "Registrar Material" : "Confirmar Material"}
              </h2>
              <p className="text-xs text-slate-400">
                {step === "form" ? "Paso 1 de 2 — Datos del material" : "Paso 2 de 2 — Revisa antes de guardar"}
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

        {/* ── Step 1: Form ─────────────────────────────────────────────── */}
        {step === "form" && (
          <form onSubmit={handleVerResumen} className="px-6 py-5 space-y-4">

            {/* Error general */}
            {errors.general && (
              <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 px-4 py-3 text-sm text-red-600 dark:text-red-400">
                {errors.general}
              </div>
            )}

            {/* Código + escaneo */}
            <div>
              <Label htmlFor="nm-codigo">Código / Código de barras</Label>
              <Input
                id="nm-codigo"
                value={form.codigo}
                onChange={(e) => set("codigo", e.target.value.toUpperCase())}
                placeholder="Ej. TUB-PVC-4, 7501234567890"
                className="mt-1 uppercase"
                style={{ textTransform: "uppercase" }}
                autoFocus
              />
              <p className="mt-0.5 text-xs text-slate-400">
                Escanea el código de barras o escríbelo manualmente
              </p>
              {errors.codigo && <p className="mt-1 text-xs text-red-500">{errors.codigo}</p>}
            </div>

            {/* Categoría */}
            <div>
              <Label htmlFor="nm-categoria">Categoría</Label>
              <select
                id="nm-categoria"
                value={form.categoria}
                onChange={(e) => set("categoria", e.target.value)}
                className={`${selectCls} mt-1`}
              >
                <option value="">Selecciona una categoría...</option>
                {CATEGORIAS_MATERIAL.map((c) => (
                  <option key={c} value={c}>{CATEGORIA_LABELS[c]}</option>
                ))}
              </select>
              {errors.categoria && <p className="mt-1 text-xs text-red-500">{errors.categoria}</p>}
            </div>

            {/* Nombre */}
            <div>
              <Label htmlFor="nm-nombre">Nombre del material</Label>
              <Input
                id="nm-nombre"
                value={form.nombre}
                onChange={(e) => set("nombre", e.target.value)}
                placeholder='Ej. Tubería PVC 4" x 6m'
                className="mt-1"
              />
              {errors.nombre && <p className="mt-1 text-xs text-red-500">{errors.nombre}</p>}
            </div>

            {/* Descripción */}
            <div>
              <Label htmlFor="nm-desc">Descripción <span className="text-slate-400 font-normal">(opcional)</span></Label>
              <textarea
                id="nm-desc"
                value={form.descripcion}
                onChange={(e) => set("descripcion", e.target.value)}
                placeholder="Detalles adicionales del material..."
                rows={2}
                className={`${textareaCls} mt-1`}
              />
            </div>

            {/* Unidad de medida + Ubicación */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="nm-unidad">Unidad de medida</Label>
                <select
                  id="nm-unidad"
                  value={form.unidad_medida}
                  onChange={(e) => set("unidad_medida", e.target.value)}
                  className={`${selectCls} mt-1`}
                >
                  <option value="">Selecciona...</option>
                  {UNIDADES_MEDIDA.map((u) => (
                    <option key={u} value={u}>{UNIDAD_LABELS[u]}</option>
                  ))}
                </select>
                {errors.unidad_medida && <p className="mt-1 text-xs text-red-500">{errors.unidad_medida}</p>}
              </div>
              <div>
                <Label htmlFor="nm-ubicacion">Ubicación en almacén <span className="text-slate-400 font-normal">(opc.)</span></Label>
                <Input
                  id="nm-ubicacion"
                  value={form.ubicacion}
                  onChange={(e) => set("ubicacion", e.target.value)}
                  placeholder="Ej. Estante A-1"
                  className="mt-1"
                />
              </div>
            </div>

            {/* Proveedor */}
            <div>
              <Label htmlFor="nm-proveedor">Proveedor <span className="text-slate-400 font-normal">(opcional)</span></Label>
              <Input
                id="nm-proveedor"
                value={form.proveedor}
                onChange={(e) => set("proveedor", e.target.value)}
                placeholder="Nombre del proveedor"
                className="mt-1"
              />
            </div>

            {/* Existencias / Stock mín / Stock máx */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Control de inventario
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="nm-existencias">Existencias</Label>
                  <Input
                    id="nm-existencias"
                    type="number"
                    min={0}
                    value={form.existencias}
                    onChange={(e) => set("existencias", e.target.value)}
                    placeholder="0"
                    className="mt-1"
                  />
                  {errors.existencias && <p className="mt-1 text-xs text-red-500">{errors.existencias}</p>}
                </div>
                <div>
                  <Label htmlFor="nm-minimo">Stock mínimo</Label>
                  <Input
                    id="nm-minimo"
                    type="number"
                    min={0}
                    value={form.stock_minimo}
                    onChange={(e) => set("stock_minimo", e.target.value)}
                    placeholder="0"
                    className="mt-1"
                  />
                  {errors.stock_minimo && <p className="mt-1 text-xs text-red-500">{errors.stock_minimo}</p>}
                </div>
                <div>
                  <Label htmlFor="nm-maximo">Stock máximo</Label>
                  <Input
                    id="nm-maximo"
                    type="number"
                    min={0}
                    value={form.stock_maximo}
                    onChange={(e) => set("stock_maximo", e.target.value)}
                    placeholder="0"
                    className="mt-1"
                  />
                  {errors.stock_maximo && <p className="mt-1 text-xs text-red-500">{errors.stock_maximo}</p>}
                </div>
              </div>
            </div>

            {/* ── Precio — solo cuando hay existencias iniciales ─────────── */}
            {ex > 0 && (
              <div className="space-y-3">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Precio del lote inicial
                  </p>
                  <p className="mb-3 text-xs text-slate-400">
                    Al registrar existencias iniciales se crea un lote de inventario. Define su costo para
                    habilitar el control de salidas por precio.
                  </p>
                  <Label htmlFor="nm-costo">
                    Costo unitario (MXN) <span className="text-slate-400 font-normal">(opcional)</span>
                  </Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">$</span>
                    <Input
                      id="nm-costo"
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.costo_unitario}
                      onChange={(e) => set("costo_unitario", e.target.value)}
                      placeholder="0.00"
                      className="pl-7"
                    />
                  </div>
                  {errors.costo_unitario && (
                    <p className="mt-1 text-xs text-red-500">{errors.costo_unitario}</p>
                  )}
                </div>

                {/* Toggle precio de venta — solo si hay costo */}
                {costoNum !== null && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/[0.06]">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[15px] text-slate-500">sell</span>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Precio de venta
                        </p>
                      </div>
                    </div>
                    <div className="px-4 py-3 space-y-2">
                      <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                        opcionPrecio === "costo"
                          ? "border-cyan-400 bg-cyan-50 dark:bg-cyan-950/20"
                          : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                      }`}>
                        <div className="flex items-center gap-2.5">
                          <input type="radio" name="nm-opcion-precio" value="costo"
                            checked={opcionPrecio === "costo"}
                            onChange={() => setOpcionPrecio("costo")}
                            className="accent-cyan-500" />
                          <div>
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Al costo de compra</p>
                            <p className="text-xs text-slate-400">Sin margen de ganancia</p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300 shrink-0">
                          ${costoNum.toFixed(2)}
                        </span>
                      </label>
                      <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                        opcionPrecio === "margen_10"
                          ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20"
                          : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                      }`}>
                        <div className="flex items-center gap-2.5">
                          <input type="radio" name="nm-opcion-precio" value="margen_10"
                            checked={opcionPrecio === "margen_10"}
                            onChange={() => setOpcionPrecio("margen_10")}
                            className="accent-emerald-500" />
                          <div>
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                              Con margen del 10%
                              <span className="ml-2 rounded-md bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">+10%</span>
                            </p>
                            <p className="text-xs text-slate-400">Precio de venta sugerido</p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          ${(costoNum * 1.1).toFixed(2)}
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Acciones */}
            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancelar
              </Button>
              <Button type="submit">
                Ver resumen →
              </Button>
            </div>
          </form>
        )}

        {/* ── Step 2: Summary ──────────────────────────────────────────── */}
        {step === "summary" && (
          <div className="px-6 py-5 space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Verifica que todo esté correcto antes de guardar.
            </p>

            {/* Resumen */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">

              {/* Identificación */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Identificación</p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div>
                    <p className="text-xs text-slate-400">Código</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white">{form.codigo.toUpperCase()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Categoría</p>
                    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${form.categoria ? CATEGORIA_COLORS[form.categoria as keyof typeof CATEGORIA_COLORS] : ""}`}>
                      {CATEGORIA_LABELS[form.categoria as keyof typeof CATEGORIA_LABELS] ?? "—"}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs text-slate-400">Nombre</p>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{form.nombre}</p>
                  </div>
                  {form.descripcion && (
                    <div className="col-span-2">
                      <p className="text-xs text-slate-400">Descripción</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{form.descripcion}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Detalles */}
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Detalles</p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div>
                    <p className="text-xs text-slate-400">Unidad de medida</p>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{UNIDAD_LABELS[form.unidad_medida as keyof typeof UNIDAD_LABELS] ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Ubicación</p>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{form.ubicacion || <span className="text-slate-400">—</span>}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs text-slate-400">Proveedor</p>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{form.proveedor || <span className="text-slate-400">—</span>}</p>
                  </div>
                </div>
              </div>

              {/* Inventario */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Inventario inicial</p>
                <div className="flex items-center justify-between">
                  <div className="flex gap-6">
                    <div>
                      <p className="text-xs text-slate-400">Existencias</p>
                      <p className="text-xl font-bold text-slate-900 dark:text-white">{form.existencias}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Stock mín.</p>
                      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{form.stock_minimo}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Stock máx.</p>
                      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{form.stock_maximo}</p>
                    </div>
                  </div>
                  <span className={`inline-block rounded-lg px-3 py-1 text-xs font-medium ${ESTADO_STOCK_COLORS[estado]}`}>
                    {estado === "optimo" ? "Óptimo" : estado === "minimo" ? "Mínimo" : "Crítico"}
                  </span>
                </div>
              </div>

              {/* Precio del lote inicial */}
              {ex > 0 && costoNum !== null && (
                <div className="px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">Precio del lote inicial</p>
                  <div className="grid grid-cols-3 gap-x-6 gap-y-1">
                    <div>
                      <p className="text-xs text-slate-400">Costo unitario</p>
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">${costoNum.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Precio de venta</p>
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                          ${(opcionPrecio === "margen_10" ? costoNum * 1.1 : costoNum).toFixed(2)}
                        </p>
                        {opcionPrecio === "margen_10" && (
                          <span className="rounded bg-emerald-100 dark:bg-emerald-900/30 px-1 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">+10%</span>
                        )}
                      </div>
                    </div>
                    {costoTotal !== null && (
                      <div>
                        <p className="text-xs text-slate-400">Costo total</p>
                        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">${costoTotal.toFixed(2)}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Acciones */}
            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <Button type="button" variant="outline" onClick={() => setStep("form")} disabled={isPending}>
                ← Editar
              </Button>
              <Button onClick={handleConfirm} isLoading={isPending}>
                Confirmar y guardar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
