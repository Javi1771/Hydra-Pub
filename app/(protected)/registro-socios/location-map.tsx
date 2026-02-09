"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  GoogleMap,
  Marker,
  useJsApiLoader,
} from "@react-google-maps/api";

const containerStyle = { width: "100%", height: "300px" };
const defaultCenter = { lat: 19.4326, lng: -99.1332 };

interface LocationMapProps {
  onLocationSelect: (lat: number, lng: number) => void;
  externalPosition?: { lat: number; lng: number } | null;
}

export default function LocationMap({
  onLocationSelect,
  externalPosition,
}: LocationMapProps) {
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
  });

  const [markerPos, setMarkerPos] = useState<google.maps.LatLngLiteral | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);

  const onLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
  }, []);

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

  if (!isLoaded) {
    return (
      <div className="flex h-[300px] w-full items-center justify-center rounded border border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
        <span className="text-sm text-zinc-500">Cargando mapa...</span>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded border border-zinc-300 dark:border-zinc-700">
      <GoogleMap
        mapContainerStyle={containerStyle}
        center={markerPos ?? defaultCenter}
        zoom={13}
        onLoad={onLoad}
        onClick={handleClick}
        options={{
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        }}
      >
        {markerPos && <Marker position={markerPos} />}
      </GoogleMap>
    </div>
  );
}
