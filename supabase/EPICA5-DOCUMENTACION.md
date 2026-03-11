# Épica 5: Gobernanza Comunitaria — Documentación Técnica

**Sprint completado:** 2026-03-04
**Issues cubiertos:** HYD-48, HYD-49, HYD-50, HYD-51, HYD-52, HYD-53, HYD-54, HYD-55, HYD-56

---

## ¿Qué hace esta épica?

Digitaliza el control de asambleas comunitarias del pozo de agua en Cazadero:

1. Admin **crea una asamblea** → el sistema pre-registra a todos los socios activos como "ausentes"
2. Admin **envía notificaciones** → cada socio recibe un email con su **credencial QR** (generado con su `citizen_id`)
3. El día de la junta, se usa el **Modo Check-in** → escaneo de QR o búsqueda manual por nombre
4. El sistema muestra el **quórum en tiempo real** (Supabase Realtime)
5. Al **cerrar la asamblea** → los socios ausentes reciben automáticamente un cargo en `cargos_pendientes` que la Épica 4 (facturación) recogerá en el siguiente recibo

---

## Archivos creados

| Archivo | Descripción |
|---------|-------------|
| `supabase/asambleas.sql` | SQL de las 3 tablas nuevas |
| `types/asambleas.ts` | Tipos compartidos del dominio |
| `lib/email.ts` | Utilidad NodeMailer para envío de credenciales |
| `app/(protected)/asambleas/schema.ts` | Validación Zod |
| `app/(protected)/asambleas/actions.ts` | Server Actions (toda la lógica de BD) |
| `app/(protected)/asambleas/page.tsx` | Página principal con tabla y stats |
| `app/(protected)/asambleas/nueva-asamblea-modal.tsx` | Modal para crear asamblea |
| `app/(protected)/asambleas/detalle-asamblea-modal.tsx` | Modal de detalle (3 vistas) |
| `app/(protected)/asambleas/qr-scanner.tsx` | Componente escáner QR (html5-qrcode) |

## Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `app/(protected)/sidebar-nav.tsx` | Entrada "Asambleas" con icono `groups` |
| `.env.local` | Variables `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM_NAME` |

---

## Base de Datos — 3 tablas nuevas

### `asambleas`
Registro de cada junta convocada.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | UUID | PK |
| `titulo` | TEXT | Nombre de la asamblea |
| `descripcion` | TEXT | Orden del día (opcional) |
| `fecha_hora` | TIMESTAMPTZ | Cuándo se realiza |
| `lugar` | TEXT | Dónde se realiza |
| `monto_multa` | NUMERIC(10,2) | Cargo por inasistencia (se congela al cierre) |
| `estado` | TEXT | `programada` → `en_curso` → `cerrada` / `cancelada` |
| `notificados` | BOOLEAN | Si ya se enviaron los emails |
| `creado_por` | UUID (FK) | Usuario que la creó |

### `asistencia_asamblea`
Un registro por socio por asamblea. Se pre-crea como 'ausente' al crear la asamblea.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `asamblea_id` | UUID (FK) | → `asambleas.id` (CASCADE DELETE) |
| `citizen_id` | UUID | → `citizens.id` de Bunker |
| `estado` | TEXT | `ausente` → `presente` / `justificado` |
| `hora_registro` | TIMESTAMPTZ | Momento exacto del check-in |

### `cargos_pendientes`
Puente entre Épica 5 y Épica 4 (facturación). Precio congelado (HYD-19).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `citizen_id` | UUID | Socio multado |
| `concepto_id` | UUID (FK) | → `conceptos_cargo.id` (trazabilidad) |
| `concepto_clave` | TEXT | **CONGELADO** al cierre |
| `concepto_descripcion` | TEXT | **CONGELADO** al cierre |
| `monto` | NUMERIC | **CONGELADO** desde `asambleas.monto_multa` |
| `asamblea_id` | UUID (FK) | Origen de la multa |
| `estado` | TEXT | `pendiente` → `aplicado` / `cancelado` |

---

## Flujo Completo

```
[ADMIN] Nueva Asamblea
    → Llena: título, fecha/hora, lugar, monto_multa
    → crearAsamblea() inserta en `asambleas`
    → Carga socios activos de `citizens` (citizens.activo = true)
    → Inserta un registro 'ausente' por socio en `asistencia_asamblea`

[ADMIN] Enviar Notificaciones
    → enviarNotificaciones(asambleaId)
    → Por cada socio con email:
        1. Genera QR con qrcode (payload = citizen_id UUID)
        2. Llama enviarCredencialAsamblea() → NodeMailer + Gmail
        3. Email con HTML profesional + QR embebido en base64
    → Marca asambleas.notificados = true

[ADMIN] Iniciar Asamblea
    → iniciarAsamblea(id) → estado = 'en_curso'
    → Modal abre vista "Check-in"

[OPERADOR] Check-in (Modo Recepción)
    → Supabase Realtime suscrito a `asistencia_asamblea`
    → Escáner QR (html5-qrcode) lee citizen_id del QR
        O búsqueda manual por nombre/folio
    → registrarAsistencia(asambleaId, citizenId)
        UPDATE asistencia_asamblea SET estado='presente', hora_registro=NOW()
    → Quórum se actualiza en tiempo real

[ADMIN] Cerrar Asamblea
    → cerrarAsamblea(id)
    → Obtiene concepto 'MULTA-ASAMBLEA' de conceptos_cargo (para trazabilidad)
    → Por cada asistencia con estado='ausente':
        INSERT INTO cargos_pendientes {
          citizen_id, concepto_id,
          concepto_clave: CONGELADO,      ← HYD-19
          concepto_descripcion: CONGELADO, ← HYD-19
          monto: asamblea.monto_multa,     ← CONGELADO
          estado: 'pendiente'
        }
    → estado = 'cerrada'

[ÉPICA 4] Motor de Facturación (HYD-40)
    → Al generar recibo mensual, consulta cargos_pendientes
        WHERE citizen_id = ? AND estado = 'pendiente'
    → Los suma al total del recibo
    → Marca cargos como 'aplicado'
```

---

## Dependencias instaladas

```
nodemailer         — Envío de emails
@types/nodemailer  — Tipos TypeScript
qrcode             — Generación de QR en servidor (base64)
@types/qrcode      — Tipos TypeScript
html5-qrcode       — Escaneo QR desde cámara del navegador
```

---

## Variables de entorno requeridas

```env
EMAIL_USER=triniummx@gmail.com
EMAIL_PASS="xxxx xxxx xxxx xxxx"   # Gmail App Password (16 chars)
EMAIL_FROM_NAME="Hydra - Pozo de Agua Cazadero"
```

---

## Prerequisito en BD

Para que el cierre genere cargos, debe existir en `conceptos_cargo`:

```sql
INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo)
VALUES ('MULTA-ASAMBLEA', 'Multa por Inasistencia a Asamblea', 'multa', 0, true)
ON CONFLICT (clave) DO NOTHING;
```

El precio de `conceptos_cargo` no importa — el monto real se toma de `asambleas.monto_multa`
(precio congelado al momento del cierre, regla HYD-19).

---

## Tareas Jira cubiertas

| Issue | Título | Estado |
|-------|--------|--------|
| HYD-48 | Épica 5: Gobernanza Comunitaria | ✅ |
| HYD-49 | HU-07: Gestión de Juntas y Pase de Lista | ✅ |
| HYD-50 | Task 1: Módulo de Creación de Asambleas | ✅ |
| HYD-51 | Task 2: Emisión Masiva de Notificaciones con QR | ✅ |
| HYD-52 | Task 3: Interfaz Modo Recepción (Check-in) | ✅ |
| HYD-53 | Task 4: Monitor de Quórum en Tiempo Real | ✅ |
| HYD-54 | HU-08: Aplicación Automática de Sanciones | ✅ |
| HYD-55 | Task 1: Cierre de Asamblea y Barrido de Ausencias | ✅ |
| HYD-56 | Task 2: Generación de Cargos Pendientes | ✅ |
