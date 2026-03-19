"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleMap, useJsApiLoader } from "@react-google-maps/api";

const containerStyle = { width: "100%", height: "300px" };
const defaultCenter = { lat: 19.4326, lng: -99.1332 };

// ── Estilos de mapa ──────────────────────────────────────────────────────────

const LIGHT_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#f0f4f8" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#4a5568" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f0f4f8" }] },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#bde3f5" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#2b6cb0" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#ffffff" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#d1dce8" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#dbeafe" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#93c5fd" }],
  },
  {
    featureType: "road.highway",
    elementType: "labels.text.fill",
    stylers: [{ color: "#1e40af" }],
  },
  {
    featureType: "road.arterial",
    elementType: "labels.text.fill",
    stylers: [{ color: "#475569" }],
  },
  {
    featureType: "road.local",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "administrative",
    elementType: "geometry",
    stylers: [{ color: "#94a3b8" }],
  },
  {
    featureType: "administrative.land_parcel",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "poi",
    elementType: "geometry",
    stylers: [{ color: "#dde8d0" }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#4a7766" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#c8dfc0" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#3d6b52" }],
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [{ color: "#e2e8f0" }],
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [{ color: "#475569" }],
  },
  {
    featureType: "landscape.man_made",
    elementType: "geometry.fill",
    stylers: [{ color: "#e8ecf2" }],
  },
  {
    featureType: "landscape.natural",
    elementType: "geometry",
    stylers: [{ color: "#dde8d8" }],
  },
];

const DARK_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#0d1117" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0d1117" }] },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#071b30" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#38bdf8" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#0f172a" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#1e3a5f" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#0f2040" }],
  },
  {
    featureType: "road.highway",
    elementType: "labels.text.fill",
    stylers: [{ color: "#7dd3fc" }],
  },
  {
    featureType: "road.arterial",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "road.local",
    elementType: "labels.text.fill",
    stylers: [{ color: "#475569" }],
  },
  {
    featureType: "administrative",
    elementType: "geometry",
    stylers: [{ color: "#334155" }],
  },
  {
    featureType: "administrative.country",
    elementType: "labels.text.fill",
    stylers: [{ color: "#94a3b8" }],
  },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#7dd3fc" }],
  },
  {
    featureType: "poi",
    elementType: "geometry",
    stylers: [{ color: "#112218" }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#4ade80" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#0a1f12" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#4ade80" }],
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "landscape.man_made",
    elementType: "geometry.fill",
    stylers: [{ color: "#131a27" }],
  },
  {
    featureType: "landscape.natural",
    elementType: "geometry",
    stylers: [{ color: "#0e1a10" }],
  },
];

// ── Marcador SVG personalizado ───────────────────────────────────────────────

function makeMarkerIcon(dark: boolean): google.maps.Icon {
  const color = dark ? "#38bdf8" : "#1337ec";
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">
      <defs>
        <filter id="sh" x="-30%" y="-10%" width="160%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="${dark ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.25)"}"/>
        </filter>
      </defs>
      <path d="M16 2 C13 7 3 18 3 25 a13 13 0 0 0 26 0 C29 18 19 7 16 2Z"
        fill="${color}" filter="url(#sh)"/>
      <circle cx="16" cy="25" r="5" fill="white" opacity="0.9"/>
    </svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(32, 42),
    anchor: new window.google.maps.Point(16, 42),
  };
}

// ── InfoWindow ───────────────────────────────────────────────────────────────

function makeInfoWindowContent(dark: boolean, lat: number, lng: number) {
  const bg     = dark ? "#1e293b" : "#ffffff";
  const text   = dark ? "#e2e8f0" : "#1e293b";
  const sub    = dark ? "#94a3b8" : "#64748b";
  const accent = dark ? "#38bdf8" : "#1337ec";
  const border = dark ? "#334155" : "#e2e8f0";

  return `
    <div style="
      font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
      background:${bg};
      border:1px solid ${border};
      border-radius:10px;
      padding:10px 14px;
      min-width:180px;
    ">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 32 32">
          <path d="M16 2 C13 7 3 18 3 25 a13 13 0 0 0 26 0 C29 18 19 7 16 2Z" fill="${accent}"/>
        </svg>
        <span style="font-size:12px;font-weight:600;color:${accent};letter-spacing:.03em;">
          Ubicación seleccionada
        </span>
      </div>
      <div style="font-size:11px;color:${sub};font-family:monospace;line-height:1.7;">
        <div>Lat:&nbsp;<span style="color:${text}">${lat.toFixed(6)}</span></div>
        <div>Lng:&nbsp;<span style="color:${text}">${lng.toFixed(6)}</span></div>
      </div>
    </div>`;
}

/** Inyecta/actualiza estilos del bubble nativo de Google Maps en el <head>. */
function injectInfoWindowTheme(dark: boolean) {
  let el = document.getElementById("gm-iw-theme") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "gm-iw-theme";
    document.head.appendChild(el);
  }
  const bg     = dark ? "#1e293b" : "#ffffff";
  const border = dark ? "#334155" : "#e2e8f0";
  const shadow = dark
    ? "0 6px 28px rgba(0,0,0,.65)"
    : "0 4px 18px rgba(0,0,0,.13)";
  const iconColor = dark ? "#94a3b8" : "#64748b";

  el.textContent = `
    /* Bubble principal */
    .gm-style-iw-c {
      background:${bg} !important;
      border:1px solid ${border} !important;
      box-shadow:${shadow} !important;
      border-radius:12px !important;
      padding:0 !important;
    }
    /* Scroll container */
    .gm-style-iw-d { overflow:hidden !important; }
    /* Cola (tail) */
    .gm-style-iw-t::after {
      background:${bg} !important;
      box-shadow:2px 4px 6px rgba(0,0,0,.25) !important;
    }
    /* Barra superior con el botón de cerrar */
    .gm-style-iw-chr {
      background:transparent !important;
      padding:4px 4px 0 0 !important;
      position:absolute !important;
      top:0 !important;
      right:0 !important;
    }
    /* Ícono × del botón cerrar */
    .gm-style-iw-chr button span {
      background-color:${iconColor} !important;
      width:12px !important;
      height:12px !important;
      margin:6px !important;
    }
  `;
}

// ── Hook detección de tema ───────────────────────────────────────────────────

function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    setDark(root.classList.contains("dark"));
    const observer = new MutationObserver(() =>
      setDark(root.classList.contains("dark"))
    );
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

// ── Componente ───────────────────────────────────────────────────────────────

interface LocationMapProps {
  onLocationSelect: (lat: number, lng: number) => void;
  externalPosition?: { lat: number; lng: number } | null;
}

export default function LocationMap({
  onLocationSelect,
  externalPosition,
}: LocationMapProps) {
  const dark = useDarkMode();
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
  });

  const [markerPos, setMarkerPos] = useState<google.maps.LatLngLiteral | null>(null);
  const mapRef       = useRef<google.maps.Map | null>(null);
  const markerRef    = useRef<google.maps.Marker | null>(null);
  const infoWinRef   = useRef<google.maps.InfoWindow | null>(null);

  const onLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
  }, []);

  // Actualizar estilo del mapa al cambiar tema
  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setOptions({ styles: dark ? DARK_STYLES : LIGHT_STYLES });
    }
  }, [dark]);

  // Actualizar ícono del marcador y estilos del InfoWindow al cambiar tema
  useEffect(() => {
    if (!isLoaded) return;
    if (markerRef.current) markerRef.current.setIcon(makeMarkerIcon(dark));
    injectInfoWindowTheme(dark);
    if (infoWinRef.current && markerPos) {
      infoWinRef.current.setContent(
        makeInfoWindowContent(dark, markerPos.lat, markerPos.lng)
      );
    }
  }, [dark, isLoaded, markerPos]);

  const handleClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const lat = e.latLng.lat();
      const lng = e.latLng.lng();
      setMarkerPos({ lat, lng });
      onLocationSelect(lat, lng);
    },
    [onLocationSelect]
  );

  useEffect(() => {
    if (!externalPosition) return;
    setMarkerPos(externalPosition);
    if (mapRef.current) {
      mapRef.current.panTo(externalPosition);
      mapRef.current.setZoom(16);
    }
  }, [externalPosition]);

  // Sincronizar marcador nativo con markerPos y tema
  useEffect(() => {
    if (!isLoaded || !mapRef.current) return;
    if (!markerPos) {
      infoWinRef.current?.close();
      markerRef.current?.setMap(null);
      markerRef.current = null;
      return;
    }

    injectInfoWindowTheme(dark);

    if (!infoWinRef.current) {
      infoWinRef.current = new window.google.maps.InfoWindow({
        pixelOffset: new window.google.maps.Size(0, -4),
        disableAutoPan: false,
      });
    }

    if (!markerRef.current) {
      markerRef.current = new window.google.maps.Marker({
        position: markerPos,
        map: mapRef.current,
        icon: makeMarkerIcon(dark),
        animation: window.google.maps.Animation.DROP,
      });
      markerRef.current.addListener("click", () => {
        if (!markerRef.current || !mapRef.current || !infoWinRef.current) return;
        const pos = markerRef.current.getPosition();
        if (!pos) return;
        infoWinRef.current.setContent(
          makeInfoWindowContent(dark, pos.lat(), pos.lng())
        );
        infoWinRef.current.open(mapRef.current, markerRef.current);
      });
    } else {
      markerRef.current.setPosition(markerPos);
      markerRef.current.setIcon(makeMarkerIcon(dark));
    }

    // Abrir automáticamente al colocar el marcador
    infoWinRef.current.setContent(
      makeInfoWindowContent(dark, markerPos.lat, markerPos.lng)
    );
    infoWinRef.current.open(mapRef.current, markerRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markerPos, isLoaded]);

  if (!isLoaded) {
    return (
      <div
        className="flex h-[300px] w-full flex-col items-center justify-center gap-2 rounded-xl
          border border-slate-200 dark:border-slate-700
          bg-slate-100 dark:bg-slate-800/60"
      >
        <span className="material-symbols-outlined animate-pulse text-[32px] text-slate-400 dark:text-slate-500">
          location_on
        </span>
        <span className="text-xs text-slate-400 dark:text-slate-500">Cargando mapa…</span>
      </div>
    );
  }

  return (
    <div
      className="overflow-hidden rounded-xl
        border border-slate-200 dark:border-slate-700
        shadow-sm dark:shadow-black/30
        ring-1 ring-slate-200/50 dark:ring-slate-700/50"
    >
      <GoogleMap
        mapContainerStyle={containerStyle}
        center={markerPos ?? defaultCenter}
        zoom={13}
        onLoad={onLoad}
        onClick={handleClick}
        options={{
          styles: dark ? DARK_STYLES : LIGHT_STYLES,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          clickableIcons: false,
          zoomControlOptions: {
            position: window.google.maps.ControlPosition.RIGHT_CENTER,
          },
          gestureHandling: "cooperative",
        }}
      />
    </div>
  );
}
