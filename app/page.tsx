import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import Link from "next/link";

export default async function Home() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  const events = await db.event.findMany({
    where: {
      visibility: "PUBLIC",
      status: { notIn: ["CANCELLED", "DELETED"] },
    },
    orderBy: {
      startAt: "asc",
    },
    take: 12,
    select: {
      id: true,
      slug: true,
      title: true,
    },
  });

  return (
    <main className="w-full min-h-[calc(100vh-4rem)] text-ink py-12 md:py-20">
      <div className="shell">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-line mb-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-signal animate-pulse" />
              <span className="text-xs font-semibold text-signal uppercase tracking-wider">
                Cartelera Comunitaria
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-ink">
              Próximos Encuentros
            </h1>
            <p className="text-sm md:text-base text-muted max-w-xl mt-2 font-sans leading-relaxed">
              Aquí se ve qué encuentros existen. Para ver detalles, fotos o confirmar asistencia
              necesitas una cuenta.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <Link
              href="/auth/sign-in"
              className="btn-invita btn-signal text-xs sm:text-sm py-2.5 px-5 font-semibold"
            >
              + Publicar un Evento
            </Link>
          </div>
        </div>

        {events.length === 0 ? (
          <div className="card-sheet p-12 md:p-16 text-center flex flex-col items-center justify-center gap-4 my-8 max-w-xl mx-auto">
            <div className="w-14 h-14 bg-signal/10 rounded-2xl border border-signal/20 flex items-center justify-center text-signal text-2xl">
              🎉
            </div>
            <h2 className="font-display text-2xl font-bold text-ink">
              No hay eventos públicos activos en este momento
            </h2>
            <p className="text-muted text-sm leading-relaxed max-w-md">
              Sé el primero en organizar un asado, reunión vecinal o encuentro con amigos.
            </p>
            <Link href="/auth/sign-in" className="btn-invita btn-signal text-sm py-2.5 px-6 mt-2">
              Crear el primer evento
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.map((event) => (
              <Link
                key={event.id}
                href={`/e/${event.slug}`}
                className="card-sheet px-5 py-4 font-display text-lg font-bold text-ink hover:text-signal transition-colors"
              >
                {event.title}
              </Link>
            ))}
          </div>
        )}

        <footer className="mt-20 pt-8 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-sans text-muted">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" />
            <span className="font-semibold text-ink">invita</span>
            <span>&bull;</span>
            <span>Plataforma comunitaria de encuentros</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/auth/sign-in" className="hover:text-ink transition-colors font-medium">
              Iniciar sesión
            </Link>
            <span>&bull;</span>
            <span>Chile (America/Santiago)</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
