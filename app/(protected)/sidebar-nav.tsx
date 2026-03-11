"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: "dashboard",
  },
  {
    label: "Asambleas",
    href: "/asambleas",
    icon: "groups",
    isNew: true,
  },
  {
    label: "Registro de Socios",
    href: "/registro-socios",
    icon: "group",
  },
  {
    label: "Contratos",
    href: "/contratos",
    icon: "description",
    isNew: true,
  },
  {
    label: "Conceptos de Cargo",
    href: "/conceptos-cargo",
    icon: "receipt_long",
  },
  {
    label: "Lecturas",
    href: "/lecturas",
    icon: "speed",
  },
  {
    label: "Recibos",
    href: "/recibos",
    icon: "receipt_long",
  },
  {
    label: "Corte de Caja",
    href: "/caja",
    icon: "point_of_sale",
  },
  {
    label: "Cooperaciones",
    href: "/cooperaciones-mayores",
    icon: "handshake",
    isNew: true,
  },
  {
    label: "Almacén",
    href: "/almacen",
    icon: "inventory_2",
    isNew: true,
  },
  {
    label: "API Tester",
    href: "/api-tester",
    icon: "api",
  },
];

export function SidebarNav({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {navItems.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(item.href + "/");

        return (
          <Link
            key={item.href}
            href={item.href}
            title={collapsed ? item.label : undefined}
            className={`group flex items-center py-2.5 rounded-lg transition-all duration-300 border-solid border-y-0 border-r-[3px] border-r-transparent
              ${collapsed ? 'justify-center px-2' : 'gap-3 px-4'}
              ${isActive
                ? "nav-item-active text-slate-900 dark:text-white"
                : "nav-item-hover text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-l-[3px] border-l-transparent"
              }`}
          >
            <span className={`material-symbols-outlined shrink-0 transition-colors ${isActive
              ? "text-[var(--color-neon-cyan)]"
              : "text-slate-400 dark:text-slate-500 group-hover:text-[var(--color-neon-cyan)]"
              }`}>
              {item.icon}
            </span>

            {/* Label — se oculta con max-w para animación suave */}
            <span className={`text-sm font-medium tracking-wide whitespace-nowrap overflow-hidden transition-all duration-300
              ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>
              {item.label}
            </span>

            {/* Badge NEW */}
            {item.isNew && (
              <span className={`shrink-0 bg-blue-100 dark:bg-[var(--color-primary)]/20
                text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]
                text-[10px] font-bold py-0.5 rounded-full
                transition-all duration-300 overflow-hidden
                ${collapsed ? 'max-w-0 opacity-0 px-0 ml-0 border-0' : 'max-w-[60px] opacity-100 px-2 ml-auto border border-blue-200 dark:border-[var(--color-primary)]/30'}`}>
                NEW
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
