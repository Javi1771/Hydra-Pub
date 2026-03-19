import Link from 'next/link';
import Image from 'next/image';
import { Outfit } from 'next/font/google';
import { LoginForm } from '@/components/auth/login-form';
import { ThemeToggle } from './theme-toggle';

const outfit = Outfit({ subsets: ['latin'], weight: ['300', '400', '500', '600', '700'] });

export const metadata = {
  title: 'Iniciar Sesión | Hydra',
};

/*
  Las burbujas viven en la zona azul. Se concentran más
  hacia el centro de dicha zona para un mejor efecto visual.
*/
const BUBBLES = [
  { size: 22, left: '12%', delay: '0s', dur: '14s' },
  { size: 44, left: '22%', delay: '3.5s', dur: '20s' },
  { size: 16, left: '32%', delay: '8s', dur: '12s' },
  { size: 36, left: '42%', delay: '1.5s', dur: '18s' },
  { size: 26, left: '18%', delay: '6s', dur: '23s' },
  { size: 12, left: '28%', delay: '11s', dur: '10s' },
  { size: 30, left: '38%', delay: '15s', dur: '19s' },
  { size: 18, left: '48%', delay: '4s', dur: '16s' },
  { size: 40, left: '25%', delay: '7.5s', dur: '22s' },
];

export default function LoginPage() {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden">

      {/* ══════════════════════════════════════════════════════════
          FONDOS — background images, intercambian con dark mode
      ══════════════════════════════════════════════════════════ */}

      {/* Modo claro */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          backgroundImage: "url('/BACKGROUND_LOGIN.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      {/* Modo oscuro */}
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          backgroundImage: "url('/BACKGROUND_DARK_LOGIN.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      {/* ══════════════════════════════════════════════════════════
          KEYFRAMES + OVERRIDES DEL FORM
      ══════════════════════════════════════════════════════════ */}
      <style>{`
        @keyframes hyd-float {
          0%   { transform: translateY(0) scale(1);        opacity: 0; }
          6%   { opacity: 0.55; }
          88%  { opacity: 0.10; }
          100% { transform: translateY(-115vh) scale(0.7); opacity: 0; }
        }
        @keyframes hyd-glow-pulse {
          0%, 100% { opacity: 0.18; transform: scale(1);    }
          50%       { opacity: 0.45; transform: scale(1.15); }
        }
        @keyframes hyd-enter-logo {
          from { opacity: 0; transform: translateY(-20px) scale(0.94); }
          to   { opacity: 1; transform: translateY(0)     scale(1); }
        }
        @keyframes hyd-enter-form {
          from { opacity: 0; transform: translateX(28px); }
          to   { opacity: 1; transform: translateX(0); }
        }
@keyframes hyd-shimmer {
          0%   { background-position: -500px 0; }
          100% { background-position:  500px 0; }
        }

        .hyd-bubble {
          position: absolute;
          border-radius: 50%;
          background: radial-gradient(circle at 35% 35%, rgba(41,182,246,.40), rgba(12,56,84,.05));
          border: 1px solid rgba(41,182,246,.30);
          animation: hyd-float linear infinite;
          will-change: transform, opacity;
        }
        .hyd-glow-orb  { animation: hyd-glow-pulse 6s ease-in-out infinite; pointer-events: none; }
        .hyd-logo-wrap { animation: hyd-enter-logo  .90s cubic-bezier(.22,1,.36,1) .10s both; }
        .hyd-form-wrap { animation: hyd-enter-form  .75s cubic-bezier(.22,1,.36,1) .20s both; }
        
/* ── Inputs (light) ─────────────────────────────── */
        .hyd-card input[type="email"],
        .hyd-card input[type="password"],
        .hyd-card input[type="text"] {
          background    : rgba(255,255,255,.80) !important;
          border        : 1.5px solid rgba(175,205,228,.85) !important;
          border-radius : 10px !important;
          padding       : 11px 14px !important;
          font-size     : 0.9375rem !important;
          color         : #111827 !important;
          transition    : all .25s ease !important;
        }
        .hyd-card input::placeholder { color: rgba(107,114,128,.60) !important; }
        .hyd-card input:focus {
          background   : rgba(255,255,255,.96) !important;
          border-color : rgba(41,182,246,.80) !important;
          box-shadow   : 0 0 0 3px rgba(41,182,246,.18), 0 0 14px rgba(41,182,246,.10) !important;
          outline: none !important;
        }

        /* ── Inputs (dark) ──────────────────────────────── */
        .dark .hyd-card input[type="email"],
        .dark .hyd-card input[type="password"],
        .dark .hyd-card input[type="text"] {
          background   : rgba(4,14,30,.72) !important;
          border       : 1.5px solid rgba(41,182,246,.22) !important;
          color        : #e2e8f0 !important;
        }
        .dark .hyd-card input::placeholder { color: rgba(148,163,184,.50) !important; }
        .dark .hyd-card input:focus {
          background   : rgba(4,14,30,.92) !important;
          border-color : rgba(41,182,246,.65) !important;
          box-shadow   : 0 0 0 3px rgba(41,182,246,.16), 0 0 20px rgba(41,182,246,.12) !important;
        }

        /* ── Labels ─────────────────────────────────────── */
        .hyd-card label {
          font-weight   : 500 !important;
          font-size     : 0.78rem !important;
          letter-spacing: .06em !important;
          text-transform: uppercase !important;
          color         : #4b5680 !important;
        }
        .dark .hyd-card label { color: rgba(148,163,184,.82) !important; }

        /* ── Botón submit ───────────────────────────────── */
        .hyd-card button[type="submit"] {
          background    : linear-gradient(135deg, #0A4F6F 0%, #0C6D8C 52%, #1592AB 100%) !important;
          border        : none !important;
          border-radius : 10px !important;
          color         : #fff !important;
          font-weight   : 700 !important;
          font-size     : .8rem !important;
          letter-spacing: .08em !important;
          text-transform: uppercase !important;
          padding       : .8rem 1rem !important;
          box-shadow    : 0 4px 20px rgba(13,109,140,.45), 0 2px 6px rgba(0,0,0,.20) !important;
          transition    : all .2s !important;
          position      : relative;
          overflow      : hidden;
        }
        .hyd-card button[type="submit"]::after {
          content: '';
          position: absolute; inset: 0;
          background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,.16) 50%, transparent 100%);
          background-size: 500px 100%;
          animation: hyd-shimmer 2.6s ease infinite;
        }
        .hyd-card button[type="submit"]:hover:not(:disabled) {
          box-shadow   : 0 6px 28px rgba(13,109,140,.60), 0 4px 12px rgba(0,0,0,.20) !important;
          transform    : translateY(-1px) !important;
        }
        .hyd-card button[type="submit"]:active   { transform: translateY(0) !important; }
        .hyd-card button[type="submit"]:disabled { opacity: .65 !important; }

        /* ── Error ──────────────────────────────────────── */
        .hyd-card .bg-red-50 {
          background   : rgba(254,226,226,.82) !important;
          border       : 1px solid rgba(239,68,68,.32) !important;
          border-radius: 10px !important;
        }
        .dark .hyd-card .bg-red-50,
        .dark .hyd-card [class*="bg-red-9"] {
          background   : rgba(69,10,10,.55) !important;
          border       : 1px solid rgba(239,68,68,.28) !important;
        }
      `}</style>

      {/* ══════════════════════════════════════════════════════════
          BURBUJAS — flotando en la zona azul izquierda (desktop)
      ══════════════════════════════════════════════════════════ */}
      <div
        className="hidden lg:block absolute inset-0 overflow-hidden pointer-events-none select-none"
        style={{ zIndex: 2 }}
        aria-hidden="true"
      >
        {BUBBLES.map((b, i) => (
          <div key={i} className="hyd-bubble" style={{
            width: b.size,
            height: b.size,
            left: b.left,
            bottom: '-64px',
            animationDelay: b.delay,
            animationDuration: b.dur,
          }} />
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════
          ORBE DE GLOW — centrado en la zona azul (desktop)
      ══════════════════════════════════════════════════════════ */}
      <div
        className="hyd-glow-orb hidden lg:block absolute rounded-full pointer-events-none"
        style={{
          zIndex: 2,
          width: 560, height: 560,
          top: '50%', left: '27.5%',
          transform: 'translate(-50%, -50%)',
          background: 'radial-gradient(circle, rgba(41,182,246,.25) 0%, rgba(10,82,114,.07) 55%, transparent 72%)',
        }}
      />

      {/* ══════════════════════════════════════════════════════════
          TOGGLE DE TEMA — esquina superior derecha
      ══════════════════════════════════════════════════════════ */}
      <div className="absolute top-0 right-0 z-40">
        <ThemeToggle />
      </div>

      {/* ══════════════════════════════════════════════════════════
          LOGO — centrado en la zona azul (desktop only)
      ══════════════════════════════════════════════════════════ */}
      <div
        className="hyd-logo-wrap hidden lg:flex flex-col items-center justify-center gap-8 absolute"
        style={{ zIndex: 10, top: '0', bottom: '0', left: '0', width: '55%' }}
      >
        {/* Desktop: badge oscuro translúcido, letras blancas siempre visibles */}
        <div
          className="p-[2px] rounded-3xl overflow-hidden will-change-transform
            shadow-[0_8px_48px_rgba(0,0,0,0.55),0_2px_12px_rgba(0,0,0,0.30)]"
          style={{ background: 'linear-gradient(135deg,rgba(56,189,248,.55) 0%,rgba(12,109,140,.80) 50%,rgba(10,79,111,.95) 100%)' }}
        >
          <div
            className="rounded-[22px] px-10 py-7 backdrop-blur-xl"
            style={{ background: 'rgba(7,21,40,0.82)' }}
          >
            <Image
              src="/logos/logo_hydra_modo_oscuro.png"
              alt="Hydra by TRINIUM"
              width={520}
              height={220}
              priority
              className="w-[280px] xl:w-[360px] 2xl:w-[400px] h-auto mix-blend-screen"
            />
          </div>
        </div>

        {/* Divisor ornamental */}
        <div className="flex items-center gap-3" style={{ width: '75%', maxWidth: 300 }}>
          <div className="flex-1 h-px"
            style={{ background: 'linear-gradient(to right, transparent, rgba(41,182,246,.55))' }} />
          <div className="flex gap-1.5 items-center">
            <span className="block w-1 h-1 rounded-full" style={{ background: 'rgba(41,182,246,.50)' }} />
            <span className="block w-2.5 h-2.5 rounded-full"
              style={{ background: 'rgba(41,182,246,.88)', boxShadow: '0 0 10px rgba(41,182,246,.75)' }} />
            <span className="block w-1 h-1 rounded-full" style={{ background: 'rgba(41,182,246,.50)' }} />
          </div>
          <div className="flex-1 h-px"
            style={{ background: 'linear-gradient(to left, transparent, rgba(41,182,246,.55))' }} />
        </div>

        {/* Tagline */}
        <div className="space-y-2 text-center">
          <p className={`${outfit.className} text-2xl font-semibold tracking-wide`}
            style={{ color: 'rgba(255,255,255,.93)' }}>
            Gestión de Pozo Comunitario
          </p>
          <p className="text-[.875rem] leading-relaxed"
            style={{ color: 'rgba(255,255,255,.45)' }}>
            Control integral de socios, lecturas,<br />facturación y almacén en un solo lugar
          </p>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════
          FORM — panel derecho (blanco/oscuro según tema)
      ══════════════════════════════════════════════════════════ */}
      <div
        className="hyd-form-wrap absolute inset-0 flex overflow-y-auto
          justify-center items-start
          lg:justify-end lg:items-center
          px-6 pt-10 pb-10
          lg:pr-[5%] lg:pl-0"
        style={{ zIndex: 10 }}
      >
        {/* Columna que contiene logo móvil + card, apilados verticalmente */}
        <div className="w-full max-w-[410px] flex flex-col items-center gap-7 lg:block">

          {/* Logo móvil — flujo normal, sin absolute, no se superpone */}
          <div className="lg:hidden shrink-0 pt-4">
            {/* Móvil: badge oscuro translúcido — mismo en ambos modos */}
            <div className="flex justify-center">
              <div
                className="p-[1.5px] rounded-2xl overflow-hidden will-change-transform
                  shadow-[0_4px_24px_rgba(0,0,0,0.40)]"
                style={{ background: 'linear-gradient(135deg,rgba(56,189,248,.60) 0%,rgba(12,109,140,.82) 50%,rgba(10,79,111,.95) 100%)' }}
              >
                <div
                  className="rounded-[14px] px-5 py-3 backdrop-blur-xl"
                  style={{ background: 'rgba(7,21,40,0.82)' }}
                >
                  <Image src="/logos/logo_hydra_modo_oscuro.png" alt="Hydra" width={240} height={101}
                    className="w-[175px] sm:w-[210px] h-auto mix-blend-screen"
                  />
                </div>
              </div>
            </div>
          </div>

        {/* ── Card glassmórfico ──────────────────────── */}
        <div className="w-full">
          <div
            className="hyd-card relative rounded-3xl p-10
              bg-white/85 dark:bg-[#0d1929]/80
              border border-white/60 dark:border-slate-700/40"
            style={{
              backdropFilter: 'blur(22px)',
              WebkitBackdropFilter: 'blur(22px)',
              boxShadow: `
                0 2px 4px rgba(0,0,0,.04),
                0 8px 32px rgba(0,0,0,.10),
                0 24px 64px rgba(0,0,0,.12),
                inset 0 1px 0 rgba(255,255,255,.55)
              `,
            }}
          >
            {/* ── Encabezado ────────────── */}
            <div className="mb-8">
              <h1 className={`${outfit.className} text-[28px] font-semibold tracking-tight
                text-gray-900 dark:text-white mb-1.5`}>
                Bienvenido
              </h1>
              <p className="text-[.8125rem] text-gray-500 dark:text-slate-400">
                Ingresa tus credenciales para acceder
              </p>
            </div>

            {/* ── Formulario ────────────── */}
            <LoginForm />

            {/* ── Links de pie ──────────── */}
            <div className="mt-7 pt-6 border-t border-black/6 dark:border-white/8 space-y-3 text-center text-[.8rem]">
              <Link href="/forgot-password"
                className="block font-medium
                  text-[#0A5272] hover:text-[#0D7090]
                  dark:text-cyan-400 dark:hover:text-cyan-300
                  transition-colors">
                ¿Olvidaste tu contraseña?
              </Link>
              <p className="text-gray-500 dark:text-slate-500">
                ¿No tienes cuenta?{' '}
                <Link href="/register"
                  className="font-semibold text-gray-800 dark:text-white
                    hover:text-[#0A5272] dark:hover:text-cyan-400 transition-colors">
                  Regístrate
                </Link>
              </p>
            </div>
          </div>
        </div>
        </div>{/* fin columna wrapper móvil */}
      </div>
    </div>
  );
}
