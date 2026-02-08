import { obtenerSiguienteFolio } from "./actions";
import { RegistroForm } from "./registro-form";

export default async function RegistroSociosPage() {
  const folio = await obtenerSiguienteFolio();

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="mb-8 text-center text-2xl font-semibold text-black dark:text-zinc-50">
          Registro de Socios
        </h1>
        <RegistroForm folioInicial={folio} />
      </div>
    </div>
  );
}
