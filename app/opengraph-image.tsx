import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Hydra — Sistema de Gestión de Agua";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#0d1117",
          position: "relative",
          overflow: "hidden",
          fontFamily: "sans-serif",
        }}
      >
        {/* Gradiente de fondo ambient */}
        <div
          style={{
            position: "absolute",
            top: -120,
            left: -80,
            width: 500,
            height: 500,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(19,55,236,0.18) 0%, transparent 70%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -100,
            right: -60,
            width: 450,
            height: 450,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(56,189,248,0.12) 0%, transparent 70%)",
          }}
        />

        {/* Barra de acento superior */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 5,
            background: "linear-gradient(90deg, #1337ec 0%, #38bdf8 60%, #4cc9f0 100%)",
          }}
        />

        {/* Patrón de puntos decorativo (right side) */}
        <div
          style={{
            position: "absolute",
            right: 60,
            top: 80,
            display: "flex",
            flexDirection: "column",
            gap: 18,
            opacity: 0.12,
          }}
        >
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} style={{ display: "flex", gap: 18 }}>
              {[0, 1, 2, 3, 4, 5].map((col) => (
                <div
                  key={col}
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: "50%",
                    background: "#38bdf8",
                  }}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Contenido principal */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 90px",
            flex: 1,
            gap: 0,
          }}
        >
          {/* Badge sistema */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 28,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#34d399",
              }}
            />
            <span
              style={{
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: "0.15em",
                textTransform: "uppercase",
                color: "#64748b",
              }}
            >
              Sistema de Gestión
            </span>
          </div>

          {/* Título principal */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              marginBottom: 20,
            }}
          >
            {/* Icono de gota */}
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 20,
                background: "linear-gradient(135deg, rgba(19,55,236,0.25) 0%, rgba(56,189,248,0.15) 100%)",
                border: "1px solid rgba(56,189,248,0.25)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                fontSize: 36,
              }}
            >
              💧
            </div>

            <span
              style={{
                fontSize: 82,
                fontWeight: 900,
                color: "#ffffff",
                letterSpacing: "-0.03em",
                lineHeight: 1,
              }}
            >
              Hydra
            </span>
          </div>

          {/* Descripción */}
          <p
            style={{
              fontSize: 26,
              color: "#94a3b8",
              lineHeight: 1.4,
              margin: 0,
              maxWidth: 660,
              marginBottom: 40,
            }}
          >
            Administración de socios, lecturas, recibos y cooperaciones en un solo lugar.
          </p>

          {/* Pills de características */}
          <div style={{ display: "flex", gap: 12 }}>
            {["Socios & Contratos", "Recibos de Agua", "Cooperaciones", "Corte de Caja"].map((tag) => (
              <div
                key={tag}
                style={{
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#94a3b8",
                }}
              >
                {tag}
              </div>
            ))}
          </div>
        </div>

        {/* Footer con nombre de organización */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "20px 90px",
            borderTop: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          <span style={{ fontSize: 16, color: "#475569", fontWeight: 500 }}>
            📍 Pozo de Agua · Cazadero
          </span>
          <span style={{ fontSize: 16, color: "#1e40af", fontWeight: 600 }}>
            hydra-real.vercel.app
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
