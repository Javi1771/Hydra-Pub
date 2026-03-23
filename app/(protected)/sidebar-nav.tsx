"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { label: "Dashboard",          href: "/dashboard",             icon: "dashboard"      },
  { label: "Asambleas",          href: "/asambleas",             icon: "groups",         isNew: true },
  { label: "Análisis de Datos",  href: "/analisis-datos",        icon: "bar_chart",      isNew: true },
  { label: "Registro de Socios", href: "/registro-socios",       icon: "group"          },
  { label: "Importar Excel",    href: "/importar-excel",         icon: "upload_file",    isNew: true },
  { label: "Contratos",          href: "/contratos",             icon: "description",    isNew: true },
  { label: "Conceptos de Cargo", href: "/conceptos-cargo",       icon: "receipt_long"   },
  { label: "Lecturas",           href: "/lecturas",              icon: "speed"          },
  { label: "Recibos",            href: "/recibos",               icon: "receipt_long"   },
  { label: "Corte de Caja",      href: "/caja",                  icon: "point_of_sale"  },
  { label: "Cooperaciones",      href: "/cooperaciones-mayores", icon: "handshake",      isNew: true },
  { label: "Almacén",            href: "/almacen",               icon: "inventory_2",    isNew: true },
  { label: "API Tester",         href: "/api-tester",            icon: "api"            },
];

export function SidebarNav({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-0.5">
      {navItems.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(item.href + "/");

        return (
          <Link
            key={item.href}
            href={item.href}
            title={collapsed ? item.label : undefined}
            /*
              px-[22px] centra el ícono de 24px en los 68px del strip:
              padding = (68 - 24) / 2 = 22px  ✓
              whitespace-nowrap evita que el texto se parta — se recorta
              limpiamente via overflow:hidden del <aside>.
              transition-colors es la única transición — 100% compositor.
            */
            className={`
              group flex items-center gap-3 py-2.5 rounded-lg
              whitespace-nowrap overflow-hidden
              border-y-0 border-r-[3px] border-r-transparent
              transition-colors duration-150
              ${isActive
                ? 'nav-item-active text-slate-900 dark:text-white'
                : 'nav-item-hover text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-l-[3px] border-l-transparent'
              }
            `}
            style={{ paddingLeft: 22, paddingRight: 22 }}
          >
            {/* Ícono — shrink-0 garantiza que nunca se comprima */}
            <span
              className={`
                material-symbols-outlined shrink-0 transition-colors duration-150
                ${isActive
                  ? 'text-[var(--color-neon-cyan)]'
                  : 'text-slate-400 dark:text-slate-500 group-hover:text-[var(--color-neon-cyan)]'
                }
              `}
            >
              {item.icon}
            </span>

            {/* Label — se recorta via overflow:hidden del aside al contraerse */}
            <span className="text-sm font-medium tracking-wide">
              {item.label}
            </span>

            {/* Badge NEW — queda al final, se recorta también */}
            {item.isNew && (
              <span className="ml-auto shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold
                bg-blue-100 dark:bg-[var(--color-primary)]/20
                text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]
                border border-blue-200 dark:border-[var(--color-primary)]/30">
                NEW
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
