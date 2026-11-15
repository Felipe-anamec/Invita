export const COMMENT_IMAGE_MAX_BYTES = 400_000;
export const COMMENT_IMAGE_MAX_EDGE = 400;
export const COMMENT_IMAGE_CONTENT_TYPE = "image/webp";
export const COMMENT_IMAGE_GRANT_TTL_SECONDS = 600;

const EVENT_ID = /^[a-z0-9]+$/;
const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function commentImageKey(eventId: string, objectId: string): string {
  return `comments/${eventId}/${objectId}.webp`;
}

export function commentImagePublicUrl(publicBase: string, key: string): string {
  return `${publicBase.replace(/\/$/, "")}/${key}`;
}

export function parseCommentImageUrl(
  publicBase: string,
  eventId: string,
  photoUrl: string
): { key: string } | null {
  if (!EVENT_ID.test(eventId)) return null;
  let base: URL;
  let candidate: URL;
  try {
    base = new URL(publicBase);
    candidate = new URL(photoUrl);
  } catch {
    return null;
  }
  if (base.protocol !== "https:" || candidate.protocol !== "https:") return null;
  if (candidate.username || candidate.password || candidate.search || candidate.hash) return null;
  if (candidate.origin !== base.origin) return null;

  const basePath = base.pathname.replace(/\/$/, "");
  const prefix = `${basePath}/comments/${eventId}/`;
  if (!candidate.pathname.startsWith(prefix) || !candidate.pathname.endsWith(".webp")) return null;

  const objectId = candidate.pathname.slice(prefix.length, -".webp".length);
  if (!OBJECT_ID.test(objectId)) return null;
  if (candidate.pathname !== `${prefix}${objectId}.webp`) return null;

  const key = `comments/${eventId}/${objectId}.webp`;
  if (candidate.href !== commentImagePublicUrl(publicBase, key)) return null;
  return { key };
}
