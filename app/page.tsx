import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import Link from "next/link";
import Image from "next/image";
import { MapPin, Users, MessageSquare, ArrowRight } from "lucide-react";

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
    include: {
      host: {
        select: {
          name: true,
          email: true,
          avatarUrl: true,
        },
      },
      theme: true,
      rsvps: {
        select: {
          status: true,
        },
      },
      comments: {
        select: {
          id: true,
        },
      },
      photos: {
        select: {
          id: true,
        },
      },
    },
  });

  return (
    <main className="w-full min-h-[calc(100vh-4rem)] bg-ground text-ink py-12 md:py-20">
      <div className="shell">
        {/* ── Header de Cartelera ── */}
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
              Descubre las celebraciones, asados y reuniones activas. Confirma tu asistencia
              directamente en cada evento.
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

        {/* ── Grid de Eventos Activos ── */}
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {events.map((event, idx) => {
              const goingCount = event.rsvps.filter((r) => r.status === "GOING").length;
              const coverUrl = event.theme?.coverImageUrl;
              const dateStr = new Intl.DateTimeFormat("es-CL", {
                weekday: "short",
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: event.timezone || "America/Santiago",
              }).format(new Date(event.startAt));

              return (
                <article
                  key={event.id}
                  className="card-sheet flex flex-col group overflow-hidden transition-all hover:shadow-md hover:-translate-y-1"
                >
                  {/* Portada 16:9 con badges */}
                  <Link
                    href={`/e/${event.slug}`}
                    className="block relative aspect-[16/9] w-full bg-black/5 overflow-hidden"
                  >
                    {coverUrl ? (
                      <Image
                        src={coverUrl}
                        alt={event.title}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-paper p-6 text-center">
                        <span className="text-3xl mb-2">🎉</span>
                        <span className="font-display font-bold text-base text-ink line-clamp-2">
                          {event.title}
                        </span>
                      </div>
                    )}

                    {/* Badge de Fecha */}
                    <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs border border-line rounded-lg px-2.5 py-1 text-xs font-sans font-semibold text-ink shadow-2xs">
                      {dateStr}
                    </div>

                    {/* Badge de Cuota (si existe) */}
                    {event.feeDescription && (
                      <div className="absolute bottom-3 right-3 bg-signal text-white rounded-lg px-2.5 py-1 text-xs font-sans font-semibold shadow-2xs max-w-[70%] truncate">
                        {event.feeDescription}
                      </div>
                    )}
                  </Link>

                  {/* Cuerpo del Evento */}
                  <div className="p-6 flex flex-col flex-1 justify-between gap-4">
                    <div>
                      <Link href={`/e/${event.slug}`}>
                        <h3 className="font-display text-xl font-bold text-ink leading-snug group-hover:text-signal transition-colors line-clamp-2">
                          {event.title}
                        </h3>
                      </Link>

                      {/* Anfitrión */}
                      <div className="flex items-center gap-2 mt-2 text-xs text-muted">
                        <span className="w-5 h-5 rounded-full bg-signal/15 text-signal font-bold flex items-center justify-center text-[10px]">
                          {(event.hostDisplayName || event.host?.name || "A")[0].toUpperCase()}
                        </span>
                        <span className="truncate">
                          Organizado por {event.hostDisplayName || event.host?.name || "Anfitrión"}
                        </span>
                      </div>

                      {/* Ubicación */}
                      {event.locationName && (
                        <div className="flex items-center gap-1.5 text-xs text-muted mt-2.5">
                          <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-signal" />
                          <span className="truncate">{event.locationName}</span>
                        </div>
                      )}

                      {/* Descripción corta */}
                      {event.description && (
                        <p className="text-xs text-muted mt-3 line-clamp-2 leading-relaxed">
                          {event.description}
                        </p>
                      )}
                    </div>

                    {/* Barra inferior */}
                    <div className="pt-4 border-t border-line flex items-center justify-between text-xs font-sans">
                      <div className="flex items-center gap-3 text-muted">
                        <span className="flex items-center gap-1.5 font-semibold text-ink">
                          <Users className="w-3.5 h-3.5 text-signal" />
                          {goingCount} inscritos
                        </span>
                        {event.comments.length > 0 && (
                          <span className="flex items-center gap-1 text-muted">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {event.comments.length}
                          </span>
                        )}
                      </div>

                      <Link
                        href={`/e/${event.slug}`}
                        className="font-bold text-signal hover:text-ink transition-colors flex items-center gap-1"
                      >
                        <span>Ver evento</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* ── Footer Discreto ── */}
        <footer className="mt-20 pt-8 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-sans text-muted">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" />
            <span className="font-semibold text-ink">invita</span>
            <span>&bull;</span>
            <span>Plataforma comunitaria de encuentros</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/auth/sign-in" className="hover:text-ink transition-colors font-medium">
              Acceso anfitriones
            </Link>
            <span>&bull;</span>
            <span>Chile (America/Santiago)</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
