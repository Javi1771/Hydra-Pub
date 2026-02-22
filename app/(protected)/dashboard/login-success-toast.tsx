'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { notify } from '@/lib/notify';

export function LoginSuccessToast() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (searchParams.get('login') !== 'success') return;

    notify.success('Sesión iniciada', 'Bienvenido de nuevo. Acceso concedido correctamente.');

    // Limpiar el param de la URL sin recargar la página
    const url = new URL(window.location.href);
    url.searchParams.delete('login');
    router.replace(url.pathname + (url.search || ''), { scroll: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
