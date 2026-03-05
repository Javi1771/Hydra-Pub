'use client';

import { useEffect, useRef } from 'react';

interface Props {
  onScan: (result: string) => void;
}

export function QrScanner({ onScan }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scannerRef = useRef<{ clear: () => void } | null>(null);

  useEffect(() => {
    let mounted = true;

    async function init() {
      const { Html5QrcodeScanner } = await import('html5-qrcode');
      if (!mounted || !containerRef.current) return;

      const scanner = new Html5QrcodeScanner(
        'qr-reader',
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
          showTorchButtonIfSupported: true,
        },
        false
      );

      scanner.render(
        (decodedText) => {
          // El QR contiene el citizen_id (UUID)
          const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          if (uuidRegex.test(decodedText.trim())) {
            onScan(decodedText.trim());
          }
        },
        (error) => { void error; }
      );

      scannerRef.current = scanner;
    }

    init();

    return () => {
      mounted = false;
      try { scannerRef.current?.clear(); } catch { /* ignore */ }
    };
  }, [onScan]);

  return (
    <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-slate-600">
      <div id="qr-reader" ref={containerRef} className="w-full" />
      <style>{`
        #qr-reader { border: none !important; }
        #qr-reader > div { border: none !important; padding: 0 !important; }
        #qr-reader__scan_region { background: #000 !important; }
        #qr-reader__dashboard { padding: 8px 12px !important; background: #f8fafc !important; }
        .dark #qr-reader__dashboard { background: #1e293b !important; color: #cbd5e1 !important; }
        #qr-reader__dashboard button {
          background: linear-gradient(135deg,#0A4F6F,#1592AB) !important;
          color: white !important;
          border: none !important;
          border-radius: 8px !important;
          padding: 6px 12px !important;
          font-size: 12px !important;
          cursor: pointer !important;
        }
        #qr-reader__camera_permission_button {
          background: linear-gradient(135deg,#0A4F6F,#1592AB) !important;
          color: white !important;
          border: none !important;
          border-radius: 8px !important;
          padding: 8px 16px !important;
          font-size: 13px !important;
        }
      `}</style>
    </div>
  );
}
