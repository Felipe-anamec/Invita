import { COMMENT_IMAGE_CONTENT_TYPE } from "@/lib/comment-image";

export async function uploadCommentImage(input: {
  eventId: string;
  guestEditToken?: string | null;
  blob: Blob;
  captchaToken: string | null;
}): Promise<string> {
  const response = await fetch("/api/comments/image-grant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      eventId: input.eventId,
      guestEditToken: input.guestEditToken ?? null,
      bytes: input.blob.size,
      captchaToken: input.captchaToken,
    }),
  });
  if (response.status === 503) throw new Error("storage_unavailable");
  if (!response.ok) throw new Error("upload_failed");
  const granted = (await response.json()) as { uploadUrl?: string; publicUrl?: string };
  if (!granted.uploadUrl || !granted.publicUrl) throw new Error("upload_failed");

  const uploaded = await fetch(granted.uploadUrl, {
    method: "PUT",
    headers: { "content-type": COMMENT_IMAGE_CONTENT_TYPE },
    body: input.blob,
  });
  if (!uploaded.ok) throw new Error("upload_failed");
  return granted.publicUrl;
}
