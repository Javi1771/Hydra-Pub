# Hydra — Convenciones del Proyecto para IA

Este archivo es leído automáticamente por Claude Code al iniciar cualquier sesión en este proyecto.
**Carlos, tu IA también lo leerá sin que tengas que pasarle contexto.**

---

## Stack

- **Framework:** Next.js 16 (App Router) + React 19
- **Lenguaje:** TypeScript 5 (strict)
- **Base de datos:** Supabase (PostgreSQL) + Drizzle ORM
- **Estilos:** Tailwind CSS 4
- **Validación:** Zod 4
- **Auth:** Supabase Auth

---

## Estructura de Carpetas

```
app/
  (auth)/          → Rutas públicas (login, register, forgot-password)
  (protected)/     → Rutas protegidas con sidebar
    dashboard/
    registro-socios/
    contratos/
    conceptos-cargo/   ← cada módulo tiene: page.tsx, actions.ts, schema.ts, *-modal.tsx
    sidebar-nav.tsx    ← agregar nueva entrada aquí al crear módulo
    layout.tsx         ← layout protegido con sidebar y auth check
components/
  ui/              → Primitivos (Button, Input, Label)
db/
  schema/          → Un archivo .ts por entidad Drizzle ORM
    index.ts       ← re-exportar todos los schemas aquí
types/             ← ⚠️ LEER CONVENCIÓN ABAJO
  finance.ts       → Tipos del dominio financiero (ConceptoCargo, Recibo, etc.)
lib/
  supabase/
    server.ts      → createClient() para Server Components y Actions
    client.ts      → createClient() para Client Components
supabase/          → Archivos .sql para ejecutar directamente en Supabase
```

---

## CONVENCIÓN CRÍTICA: Tipos Compartidos van en `types/`

> **Regla:** Si un tipo, interfaz o enum se usa en más de un archivo (actions, página, modal, schema Zod),
> debe definirse en `types/` y ser importado desde ahí. **Nunca redefinir el mismo tipo en dos lugares.**

### Tipos disponibles

| Archivo | Qué contiene |
|---|---|
| `types/finance.ts` | `TipoConcepto`, `ConceptoCargo`, `DetalleRecibo`, `Recibo`, `formatMXN` |

### Al crear un nuevo módulo

Si el módulo tiene tipos que otros módulos usarán → crea `types/[dominio].ts`.
Si los tipos son internos al módulo → pueden vivir en el `schema.ts` del módulo.

```typescript
// ✅ CORRECTO — importar del archivo de tipos
import { TipoConcepto, TIPO_LABELS, ConceptoCargo } from "@/types/finance";

// ❌ INCORRECTO — redefinir el tipo en otro lugar
const TIPOS = ["consumo", "servicio"] as const; // NO si ya existe en types/
```

---

## Patrón de Módulo (cómo crear una pantalla nueva)

Cada módulo en `app/(protected)/[nombre-modulo]/` debe tener:

```
[nombre-modulo]/
  page.tsx          → Client Component. Estado, carga de datos, tabla, modales.
  actions.ts        → "use server". Toda la lógica de BD. Exporta tipos de respuesta.
  schema.ts         → Zod schema. Importa tipos de `@/types/` si aplica.
  nuevo-*-modal.tsx → Modal para crear.
  editar-*-modal.tsx → Modal para editar.
```

**Siempre agregar la nueva ruta en `app/(protected)/sidebar-nav.tsx`.**

---

## CONVENCIÓN CRÍTICA: Precio Congelado en Recibos (HYD-19)

> Al generar cualquier línea de un recibo, **NUNCA** leer el precio desde `conceptos_cargo`
> en tiempo de generación y guardarlo como FK. Siempre copiar el precio vigente en ese momento.

```typescript
// ✅ CORRECTO — precio congelado en detalle_recibo
await supabase.from("detalle_recibo").insert({
  recibo_id,
  concepto_id: concepto.id,          // FK para trazabilidad
  concepto_clave: concepto.clave,    // CONGELADO
  concepto_descripcion: concepto.descripcion, // CONGELADO
  precio_unitario_aplicado: concepto.precio,  // CONGELADO ← crítico
  cantidad,
  subtotal: String(Number(concepto.precio) * cantidad),
});

// ❌ INCORRECTO — leer precio desde conceptos_cargo al mostrar el recibo
const { data: concepto } = await supabase.from("conceptos_cargo").select("precio")...
// Esto mostraría el precio ACTUAL, no el del momento en que se emitió el recibo.
```

Ver `types/finance.ts` → interfaz `DetalleRecibo` para la forma completa.
Ver `supabase/recibos.sql` cuando se implemente la Épica de Recibos.

---

## Patrones de Código

### Server Actions (`actions.ts`)
```typescript
"use server";
// 1. Validar con Zod
// 2. Obtener cliente Supabase (await createClient())
// 3. Operar con BD
// 4. Retornar { success: boolean, error?: string, fieldErrors?: Record<string,string[]> }
```

> **CRÍTICO:** Nunca re-exportar tipos desde archivos `"use server"`.
> Next.js/Turbopack intenta evaluar todos los exports como valores en runtime y lanza
> `ReferenceError: X is not defined`. Los tipos deben importarse siempre directamente desde `@/types/`.
>
> ```typescript
> // ❌ INCORRECTO — en un archivo "use server"
> export type { ConceptoCargo };
>
> // ✅ CORRECTO — en el componente que lo necesita
> import type { ConceptoCargo } from "@/types/finance";
> ```

### Soft Delete
```typescript
// NUNCA hacer DELETE en tablas que tengan relaciones con recibos/históricos
// Siempre hacer: .update({ activo: false })
```

### Modales
```typescript
// Siempre recibir `open: boolean` o `item: T | null` para controlar visibilidad
// Si item es null → no renderizar (return null)
// Limpiar estado al cerrar (formRef.current?.reset())
```

### Validación Zod en schema.ts
```typescript
// Importar tipos de @/types/ cuando el enum ya está definido ahí
import { TIPOS_CONCEPTO } from "@/types/finance";
export const miSchema = z.object({
  tipo: z.enum(TIPOS_CONCEPTO), // reutilizar, no redefinir
});
```

---

## Base de Datos — Reglas

- Los archivos `.sql` van en `supabase/` y se ejecutan manualmente en el editor SQL de Supabase.
- Siempre habilitar RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
- Siempre crear trigger para `updated_at`.
- Los schemas de Drizzle van en `db/schema/[tabla].ts` y se re-exportan en `db/schema/index.ts`.
- **No borrar registros** que puedan estar referenciados en recibos. Usar `activo = false`.
