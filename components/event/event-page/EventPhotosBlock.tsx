"use client";

import { useState, useRef, useTransition } from "react";
import NextImage from "next/image";
import { Camera, Image as ImageIcon, Trash2, X, ShieldCheck } from "lucide-react";
import type { EventData } from "./types";
import type { ResolvedTheme } from "@/lib/theme";
import { prepareAlbumImage } from "@/lib/client-image";
import { addEventPhoto, deleteEventPhoto } from "@/app/actions/event/photos";
import { addComment } from "@/app/actions/event/comments";
import { useCaptcha } from "@/components/ui/CaptchaProvider";
import { CAPTCHA_RESPONSE_FIELD } from "@/lib/captcha-types";

type ThreadComment = {
  id: string;
  guestName: string;
  body: string;
  createdAt: Date;
};

type PhotoItem = {
  id: string;
  url: string;
  caption: string | null;
  uploaderName: string | null;
  uploaderId: string | null;
  isVenuePhoto: boolean;
  createdAt: Date;
  comments?: ThreadComment[];
};

export function EventPhotosBlock({
  event,
  isHost,
  isApprovedGuest,
  guestEditToken,
  guestRsvpId,
  theme: t,
  canComment,
  authorName,
}: {
  event: EventData;
  isHost: boolean;
  isApprovedGuest: boolean;
  guestEditToken?: string | null;
  guestRsvpId?: string | null;
  theme: ResolvedTheme;
  canComment: boolean;
  authorName: string;
}) {
  const [photos, setPhotos] = useState<PhotoItem[]>((event.photos as PhotoItem[]) || []);
  const [albumComments, setAlbumComments] = useState<ThreadComment[]>(
    (event.albumComments ?? []).map((comment) => ({
      id: comment.id,
      guestName: comment.guestName,
      body: comment.body,
      createdAt: new Date(comment.createdAt),
    }))
  );
  const [albumDraft, setAlbumDraft] = useState("");
  const [photoDraft, setPhotoDraft] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "venue" | "community">("all");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<"idle" | "compressing" | "uploading">("idle");
  const [caption, setCaption] = useState("");
  const [asVenuePhoto, setAsVenuePhoto] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<PhotoItem | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { runWithCaptcha } = useCaptcha();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUpload = isHost || (isApprovedGuest && event.guestsCanAddAlbumPhotos);

  const venuePhotos = photos.filter((p) => p.isVenuePhoto);
  const communityPhotos = photos.filter((p) => !p.isVenuePhoto);

  const displayedPhotos =
    activeTab === "venue" ? venuePhotos : activeTab === "community" ? communityPhotos : photos;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileToUpload(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setShowUploadModal(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUploadSubmit = async () => {
    if (!fileToUpload) return;
    setIsUploading(true);
    setUploadStatus("compressing");

    try {
      // Client-side compression
      const compressed = await prepareAlbumImage(fileToUpload);

      setUploadStatus("uploading");
      const form = new FormData();
      form.append("file", compressed);
      form.append("eventId", event.id);
      if (guestEditToken) {
        form.append("guestEditToken", guestEditToken);
      }

      const res = await runWithCaptcha("image_upload", (token) => {
        if (token) form.set(CAPTCHA_RESPONSE_FIELD, token);
        return fetch("/api/upload", { method: "POST", body: form });
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || "Error al subir la imagen");
      }

      const { url } = (await res.json()) as { url: string };

      // Register photo in db
      const result = await addEventPhoto({
        eventId: event.id,
        url,
        caption: caption.trim() || undefined,
        isVenuePhoto: isHost ? asVenuePhoto : false,
        guestEditToken: guestEditToken ?? undefined,
      });

      if (result.success && result.photo) {
        const newPhoto: PhotoItem = {
          ...result.photo,
          createdAt: new Date(result.photo.createdAt),
          comments: [],
        };
        setPhotos((prev) => [newPhoto, ...prev]);
        setShowUploadModal(false);
        setFileToUpload(null);
        setPreviewUrl(null);
        setCaption("");
        setAsVenuePhoto(false);
      } else {
        alert(result.error || "No se pudo registrar la foto");
      }
    } catch (err: unknown) {
      console.error("Error subiendo foto:", err);
      alert(err instanceof Error ? err.message : "Error inesperado al subir la foto");
    } finally {
      setIsUploading(false);
      setUploadStatus("idle");
    }
  };

  const publishComment = async (scope: "album" | "photo", body: string, photoId?: string) => {
    const text = body.trim();
    if (!text) return null;
    const result = await runWithCaptcha("comment", (token) =>
      addComment(
        {
          eventId: event.id,
          guestName: authorName,
          body: text,
          scope,
          photoId,
          guestEditToken: guestEditToken ?? undefined,
        },
        token
      )
    );
    if (!result.success || !result.id) {
      alert("error" in result ? result.error : "No se pudo publicar el comentario");
      return null;
    }
    return {
      id: result.id,
      guestName: authorName,
      body: text,
      createdAt: new Date(),
    } satisfies ThreadComment;
  };

  const submitAlbumComment = () => {
    const draft = albumDraft;
    startTransition(async () => {
      const saved = await publishComment("album", draft);
      if (!saved) return;
      setAlbumComments((current) => [...current, saved]);
      setAlbumDraft("");
    });
  };

  const submitPhotoComment = () => {
    if (!selectedPhoto) return;
    const photoId = selectedPhoto.id;
    const draft = photoDraft;
    startTransition(async () => {
      const saved = await publishComment("photo", draft, photoId);
      if (!saved) return;
      const append = (photo: PhotoItem) =>
        photo.id === photoId ? { ...photo, comments: [...(photo.comments ?? []), saved] } : photo;
      setPhotos((current) => current.map(append));
      setSelectedPhoto((current) => (current ? append(current) : current));
      setPhotoDraft("");
    });
  };

  const handleDeletePhoto = (photoId: string) => {
    if (!confirm("¿Deseas eliminar esta foto?")) return;
    startTransition(async () => {
      const res = await deleteEventPhoto({
        photoId,
        guestEditToken: guestEditToken ?? undefined,
      });
      if (res.success) {
        setPhotos((prev) => prev.filter((p) => p.id !== photoId));
        if (selectedPhoto?.id === photoId) {
          setSelectedPhoto(null);
        }
      } else {
        alert(res.error || "No se pudo eliminar la foto");
      }
    });
  };

  return (
    <section className="card-sheet mb-8 p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--line)]">
        <div>
          <h2 className="text-xl font-bold font-display tracking-tight text-[var(--ink)]">
            Álbumes
          </h2>
          <p className="text-xs text-[var(--muted)] mt-1">
            Un álbum colaborativo de este encuentro.
          </p>
        </div>

        {/* Upload Button */}
        {canUpload && (
          <div className="flex items-center gap-3">
            <input
              type="file"
              ref={fileInputRef}
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileSelect}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn-invita btn-signal inline-flex items-center gap-2 text-xs py-2.5 px-4"
            >
              <Camera size={14} />
              <span>Subir Foto</span>
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 pt-4 pb-4">
        <button
          onClick={() => setActiveTab("all")}
          className={`px-3 py-1.5 text-xs font-sans font-semibold rounded-lg border transition-all ${
            activeTab === "all"
              ? "bg-[var(--ink)] text-[var(--ground)] border-[var(--ink)] shadow-2xs"
              : "bg-[var(--paper)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)] hover:bg-black/5"
          }`}
        >
          Todas ({photos.length})
        </button>
        <button
          onClick={() => setActiveTab("venue")}
          className={`px-3 py-1.5 text-xs font-sans font-semibold rounded-lg border transition-all ${
            activeTab === "venue"
              ? "bg-[var(--ink)] text-[var(--ground)] border-[var(--ink)] shadow-2xs"
              : "bg-[var(--paper)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)] hover:bg-black/5"
          }`}
        >
          El Recinto ({venuePhotos.length})
        </button>
        <button
          onClick={() => setActiveTab("community")}
          className={`px-3 py-1.5 text-xs font-sans font-semibold rounded-lg border transition-all ${
            activeTab === "community"
              ? "bg-[var(--ink)] text-[var(--ground)] border-[var(--ink)] shadow-2xs"
              : "bg-[var(--paper)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)] hover:bg-black/5"
          }`}
        >
          Comunidad ({communityPhotos.length})
        </button>
      </div>

      {/* Grid */}
      {displayedPhotos.length === 0 ? (
        <div className="py-12 text-center rounded-xl border border-dashed border-[var(--line)] bg-[var(--ground)]/40 p-8 mt-2">
          <ImageIcon className="mx-auto text-[var(--muted)] mb-3" size={32} />
          <h3 className="font-display font-bold text-base text-[var(--ink)]">
            Aún no hay fotos en esta sección
          </h3>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
            {canUpload
              ? "Sé el primero en compartir fotos del lugar o de la previa del evento."
              : "Las fotos que publique el anfitrión aparecerán aquí."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-2">
          {displayedPhotos.map((photo) => (
            <div
              key={photo.id}
              onClick={() => {
                setPhotoDraft("");
                setSelectedPhoto(photo);
              }}
              className="group relative aspect-square bg-[var(--ground)] rounded-xl border border-white/10 overflow-hidden cursor-pointer shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all"
            >
              <NextImage
                src={photo.url}
                alt={photo.caption || "Foto del evento"}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />

              {/* Badges overlay */}
              <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
                {photo.isVenuePhoto && (
                  <span className="bg-[var(--ink)] text-[var(--ground)] text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 border border-white/20">
                    Recinto
                  </span>
                )}
              </div>

              {/* Bottom Caption / Author Bar on Hover */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2 pt-6 text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-between">
                <span className="truncate font-sans text-[11px] font-medium">
                  {photo.caption || photo.uploaderName}
                </span>
                {photo.isVenuePhoto && (
                  <ShieldCheck size={12} className="text-[var(--signal)] flex-shrink-0" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <CommentThread
        title="Comentarios del álbum"
        comments={albumComments}
        draft={albumDraft}
        setDraft={setAlbumDraft}
        onSubmit={submitAlbumComment}
        canComment={canComment}
        pending={isPending}
      />

      {/* Lightbox Modal */}
      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-[var(--paper)] border-2 border-[var(--ink)] hard-shadow overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-[var(--line)] bg-[var(--ground)]">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Por {selectedPhoto.uploaderName || "Anónimo"}
                </span>
                {selectedPhoto.isVenuePhoto && (
                  <span className="bg-[var(--signal)] text-white text-[9px] font-mono font-bold uppercase px-1.5 py-0.5">
                    Oficial Recinto
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {(isHost || (guestRsvpId && selectedPhoto.uploaderId === guestRsvpId)) && (
                  <button
                    onClick={() => handleDeletePhoto(selectedPhoto.id)}
                    className="p-1.5 text-red-600 hover:bg-red-50 transition-colors"
                    title="Eliminar foto"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                <button
                  onClick={() => setSelectedPhoto(null)}
                  className="p-1.5 text-[var(--ink)] hover:bg-[var(--line)] transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Image */}
            <div className="relative w-full max-h-[70vh] aspect-video bg-black flex items-center justify-center">
              <NextImage
                src={selectedPhoto.url}
                alt={selectedPhoto.caption || "Foto del evento"}
                fill
                sizes="(max-width: 1200px) 90vw, 1000px"
                className="object-contain"
              />
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[var(--line)] bg-[var(--paper)] max-h-64 overflow-y-auto">
              {selectedPhoto.caption && (
                <p className="text-sm font-sans text-[var(--ink)] mb-3">{selectedPhoto.caption}</p>
              )}
              <CommentThread
                title="Comentarios de esta foto"
                comments={selectedPhoto.comments ?? []}
                draft={photoDraft}
                setDraft={setPhotoDraft}
                onSubmit={submitPhotoComment}
                canComment={canComment}
                pending={isPending}
              />
            </div>
          </div>
        </div>
      )}

      {/* Upload Preview & Caption Modal */}
      {showUploadModal && previewUrl && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative max-w-lg w-full bg-[var(--paper)] rounded-2xl border border-white/10 shadow-xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--line)] mb-4">
              <h3 className="font-display font-bold text-lg text-[var(--ink)]">
                Publicar Fotografía
              </h3>
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  setFileToUpload(null);
                  setPreviewUrl(null);
                }}
                disabled={isUploading}
                className="p-1.5 rounded-lg hover:bg-[var(--line)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative aspect-video w-full bg-[var(--ground)] rounded-xl border border-white/10 mb-4 overflow-hidden">
              <NextImage src={previewUrl} alt="Vista previa" fill className="object-contain" />
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-[var(--muted)] mb-1">
                  Leyenda / Descripción (opcional)
                </label>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Ej: La terraza lista para la tarde..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--paper)] rounded-lg border border-white/15 focus:outline-none focus:border-[var(--signal)] font-sans"
                  maxLength={120}
                />
              </div>

              {isHost && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={asVenuePhoto}
                    onChange={(e) => setAsVenuePhoto(e.target.checked)}
                    className="accent-[var(--signal)] w-4 h-4"
                  />
                  <span className="text-xs font-sans text-[var(--ink)] font-semibold">
                    Marcar como foto oficial del recinto / instalaciones
                  </span>
                </label>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadModal(false);
                    setFileToUpload(null);
                    setPreviewUrl(null);
                  }}
                  disabled={isUploading}
                  className="btn-invita text-xs py-2 px-4"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleUploadSubmit}
                  disabled={isUploading}
                  className="btn-invita btn-signal text-xs py-2 px-5 inline-flex items-center gap-2"
                >
                  {isUploading ? (
                    <>
                      <span className="animate-spin">⏳</span>
                      <span>
                        {uploadStatus === "compressing" ? "Optimizando..." : "Subiendo..."}
                      </span>
                    </>
                  ) : (
                    <span>Publicar</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function CommentThread({
  title,
  comments,
  draft,
  setDraft,
  onSubmit,
  canComment,
  pending,
}: {
  title: string;
  comments: ThreadComment[];
  draft: string;
  setDraft: (value: string) => void;
  onSubmit: () => void;
  canComment: boolean;
  pending: boolean;
}) {
  return (
    <div className="mt-6 border-t border-[var(--line)] pt-5">
      <h3 className="text-sm font-semibold text-[var(--ink)]">{title}</h3>
      {comments.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--muted)]">Todavía no hay comentarios.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {comments.map((comment) => (
            <li key={comment.id} className="text-sm">
              <span className="font-semibold text-[var(--ink)]">{comment.guestName}</span>
              <p className="text-[var(--ink)] whitespace-pre-wrap">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      {canComment && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Escribe un comentario…"
            maxLength={2000}
            className="min-w-0 flex-1 px-3.5 py-2.5 text-sm bg-[var(--paper)] rounded-lg border border-white/15 focus:outline-none focus:border-[var(--signal)]"
          />
          <button
            type="submit"
            disabled={pending || !draft.trim()}
            className="btn-invita btn-signal text-xs py-2 px-4"
          >
            Comentar
          </button>
        </form>
      )}
    </div>
  );
}
