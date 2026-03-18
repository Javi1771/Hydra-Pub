import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SileoProvider } from "@/components/ui/sileo-provider";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const APP_URL = "https://hydra-real.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Hydra — Sistema de Gestión",
    template: "%s | Hydra",
  },
  description:
    "Sistema integral de gestión para Pozo de Agua Cazadero. Administración de socios, contratos, lecturas, recibos y cooperaciones.",
  keywords: [
    "gestión agua", "recibos agua", "socios", "cooperaciones",
    "pozo de agua", "cazadero", "hydra sistema",
  ],
  authors: [{ name: "TriniumMX" }],
  creator: "TriniumMX",
  other: {
    "google": "notranslate",
  },
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    type: "website",
    locale: "es_MX",
    url: APP_URL,
    siteName: "Hydra",
    title: "Hydra — Sistema de Gestión",
    description:
      "Sistema integral de gestión para Pozo de Agua Cazadero. Socios, lecturas, recibos y cooperaciones.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Hydra — Sistema de Gestión de Agua",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Hydra — Sistema de Gestión",
    description:
      "Sistema integral de gestión para Pozo de Agua Cazadero.",
    images: ["/opengraph-image"],
  },
  icons: {
    icon: "/logos/logo_hydra_modo_oscuro.png",
    apple: "/logos/logo_hydra_modo_oscuro.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" translate="no" suppressHydrationWarning>
      {/* Material Symbols: link con precedence para que React 19 lo eleve al <head> */}
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
        rel="stylesheet"
        precedence="default"
      />
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {/* Script de tema — inline síncrono para evitar flash en dark mode */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.theme==='dark'||(!('theme' in localStorage)&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')}}catch(_){}`,
          }}
        />
        {children}
        <SileoProvider />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
