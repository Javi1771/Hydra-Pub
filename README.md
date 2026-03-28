# Hydra 1.0 — Sistema de Gestión para Comunidades de Agua

Sistema administrativo integral para cooperativas y comunidades con servicio de agua. Permite gestionar socios, lecturas de medidores, facturación, cobros en caja, cooperaciones y generación de recibos en PDF.

---

## Diagrama de Arquitectura

```mermaid
graph TD

    hydra_system_overview.cv::community_member["**Miembro de la Comunidad**<br>[External]"]
    hydra_system_overview.cv::hydra["**Sistema Hydra**<br>package.json `name: hydra1.0`, next.config.ts `nextConfig`"]
    hydra_system_overview.cv::water_well_control["**Sistema de Control del Pozo de Agua**<br>[External]"]
    subgraph hydra_system_overview.cv::hydra_boundary["**Sistema Hydra**<br>[External]"]
        hydra_system_overview.cv::webapp["**Aplicación Web**<br>app/layout.tsx `RootLayout`, app/page.tsx `HomePage`"]
        hydra_system_overview.cv::api["**API Backend**<br>app/api/ciudadanos/route.ts, app/api/v1/route.ts"]
        hydra_system_overview.cv::database["**Base de Datos**<br>db/index.ts `drizzle`, db/schema/index.ts `schema`"]
        hydra_system_overview.cv::auth_service["**Servicio de Autenticación**<br>lib/auth.ts `AuthService`, lib/supabase/server.ts `createServerClient`"]
        hydra_system_overview.cv::webapp -->|"Realiza llamadas a"| hydra_system_overview.cv::api
        hydra_system_overview.cv::api -->|"Lee y escribe en"| hydra_system_overview.cv::database
        hydra_system_overview.cv::api -->|"Autentica y autoriza usuarios con"| hydra_system_overview.cv::auth_service
    end
    hydra_system_overview.cv::community_member -->|"Gestiona el servicio de agua a través de"| hydra_system_overview.cv::hydra
    hydra_system_overview.cv::community_member -->|"Usa"| hydra_system_overview.cv::webapp
    hydra_system_overview.cv::hydra -->|"Controla y monitorea"| hydra_system_overview.cv::water_well_control
    hydra_system_overview.cv::api -->|"Controla y monitorea"| hydra_system_overview.cv::water_well_control
```

*Generado con [CodeViz.ai](https://codeviz.ai)*

---

## Stack Tecnológico

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router) + React 19 |
| Lenguaje | TypeScript 5 (strict) |
| Base de datos | Supabase (PostgreSQL) + Drizzle ORM |
| Autenticación | Supabase Auth |
| Estilos | Tailwind CSS 4 |
| Validación | Zod 4 |
| PDF | pdf-lib |
| Excel | ExcelJS / XLSX |
| Gráficas | Recharts |
| QR | qrcode + html5-qrcode |
| Email | Nodemailer |

---

## Módulos del Sistema

### Panel Administrativo (Operadores)

| Módulo | Descripción |
|---|---|
| **Dashboard** | Vista general con accesos rápidos al ciclo de facturación mensual |
| **Registro de Socios** | Alta, edición y gestión documental de socios (roles: Usuario/Socio) |
| **Contratos** | Administración de contratos por medidor y predio |
| **Lecturas** | Captura de lecturas de medidores y cálculo de consumo |
| **Conceptos de Cargo** | Configuración de tarifas: consumo, servicios, multas (fija/única/incremental) |
| **Recibos** | Generación masiva de recibos por periodo, impresión de tickets PDF |
| **Caja** | Cobro de recibos pendientes, búsqueda por nombre/CURP/medidor, cortes de caja |
| **Cooperaciones** | Gestión de aportaciones especiales (pequeñas incluidas en recibo, grandes como recibo independiente) |
| **Asambleas** | Registro y seguimiento de asambleas de la comunidad |
| **Análisis de Datos** | Reportes y visualizaciones de consumo e ingresos |
| **Almacén** | Control de inventario de materiales |
| **Importar Excel** | Carga masiva de socios desde archivos Excel |

### Portal Ciudadano (API)

API REST para que los socios consulten su cuenta desde una app o portal web:

| Endpoint | Descripción |
|---|---|
| `POST /api/ciudadanos/auth/login` | Login con email o folio de socio |
| `GET /api/ciudadanos/me` | Perfil del ciudadano + contratos |
| `GET /api/ciudadanos/me/cuenta` | Saldo pendiente y cooperaciones |
| `GET /api/ciudadanos/me/recibos` | Historial de recibos |
| `GET /api/ciudadanos/me/recibos/:id/ticket` | Ticket de pago en PDF |

---

## Estructura del Proyecto

```
app/
  (auth)/              → Rutas públicas: login, registro, recuperar contraseña
  (protected)/         → Rutas protegidas con sidebar y autenticación
    dashboard/
    registro-socios/
    contratos/
    lecturas/
    conceptos-cargo/
    recibos/
    caja/
    cooperaciones-mayores/
    asambleas/
    analisis-datos/
    almacen/
    importar-excel/
    api-tester/
  api/
    ciudadanos/        → Portal ciudadano (auth, perfil, recibos, cooperaciones)
    v1/                → API interna (socios, recibos, cooperaciones, comprobantes)
components/
  ui/                  → Primitivos: Button, Input, Modal, Alert, Select, StepProgress…
db/
  schema/              → Schemas Drizzle por entidad (medidores, lecturas, recibos…)
lib/
  supabase/            → Clientes server/client de Supabase
  pdf/                 → Generación de tickets y recibos en PDF
types/                 → Tipos compartidos del dominio (finance.ts, etc.)
supabase/              → Migraciones SQL para ejecutar en Supabase
```

---

## Características Destacadas

- **Precio congelado en recibos** — Al emitir un recibo, el precio vigente se copia en el detalle para preservar el histórico aunque cambie la tarifa.
- **Soft delete** — Los registros con historial financiero nunca se eliminan; se marcan como `activo = false`.
- **Generación masiva de recibos** — Un solo click genera todos los recibos del periodo (consumo + mora + cooperaciones pequeñas + cargos fijos).
- **Multas configurables** — Tipos: única, fija mensual e incremental por días de retraso.
- **Tickets PDF ~80mm** — Compatibles con impresoras térmicas de punto de venta.
- **Portal ciudadano** — API con autenticación JWT (Supabase) para que los socios consulten su cuenta sin acceso al panel administrativo.
- **Importación Excel** — Alta masiva de socios con validación y asignación de roles automática.

---

## Requisitos

- Node.js 20+
- Cuenta en [Supabase](https://supabase.com) con proyecto configurado
- Variables de entorno en `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
DATABASE_URL=...
```

## Instalación

```bash
npm install
npm run dev
```

---

## Licencia

Proyecto privado — todos los derechos reservados.
