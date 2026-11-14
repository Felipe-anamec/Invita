import { createHash, randomUUID } from "crypto";
import {
  COMMENT_IMAGE_CONTENT_TYPE,
  COMMENT_IMAGE_GRANT_TTL_SECONDS,
  COMMENT_IMAGE_MAX_BYTES,
  commentImageKey,
  commentImagePublicUrl,
  parseCommentImageUrl,
} from "@/lib/comment-image";
import { redisDel, redisGet, redisSet } from "@/lib/redis";
import { headR2Object, presignR2Put, readR2Config } from "@/lib/r2";

export type CommentImageGrant = {
  eventId: string;
  authorKey: string;
  bytes: number;
  key: string;
};

export function commentAuthorKey(
  sessionUserId: string | null,
  guestEditToken: string | null
): string | null {
  if (sessionUserId) return `user:${sessionUserId}`;
  if (!guestEditToken) return null;
  return `guest:${createHash("sha256").update(guestEditToken).digest("hex")}`;
}

function grantRedisKey(objectKey: string): string {
  return `comment-image:${objectKey}`;
}

export async function issueCommentImageGrant(input: {
  eventId: string;
  authorKey: string;
  bytes: number;
}): Promise<{ uploadUrl: string; publicUrl: string } | null> {
  const config = readR2Config();
  if (!config) return null;
  if (!Number.isInteger(input.bytes) || input.bytes < 1 || input.bytes > COMMENT_IMAGE_MAX_BYTES) {
    return null;
  }
  const key = commentImageKey(input.eventId, randomUUID());
  const grant: CommentImageGrant = {
    eventId: input.eventId,
    authorKey: input.authorKey,
    bytes: input.bytes,
    key,
  };
  const stored = await redisSet(
    grantRedisKey(key),
    JSON.stringify(grant),
    COMMENT_IMAGE_GRANT_TTL_SECONDS
  );
  if (!stored) return null;
  return {
    uploadUrl: presignR2Put(config, key, input.bytes, 120),
    publicUrl: commentImagePublicUrl(config.publicBaseUrl, key),
  };
}

export async function claimCommentImage(input: {
  photoUrl: string;
  eventId: string;
  authorKey: string;
}): Promise<string | null> {
  const config = readR2Config();
  if (!config) return null;
  const parsed = parseCommentImageUrl(config.publicBaseUrl, input.eventId, input.photoUrl);
  if (!parsed) return null;
  const raw = await redisGet(grantRedisKey(parsed.key));
  if (!raw) return null;
  let grant: CommentImageGrant;
  try {
    grant = JSON.parse(raw) as CommentImageGrant;
  } catch {
    return null;
  }
  if (
    grant.key !== parsed.key ||
    grant.eventId !== input.eventId ||
    grant.authorKey !== input.authorKey ||
    grant.bytes < 1 ||
    grant.bytes > COMMENT_IMAGE_MAX_BYTES
  ) {
    return null;
  }
  const head = await headR2Object(config, parsed.key);
  if (!head?.contentType?.startsWith(COMMENT_IMAGE_CONTENT_TYPE)) return null;
  if (head.contentLength !== grant.bytes) return null;
  await redisDel(grantRedisKey(parsed.key));
  return commentImagePublicUrl(config.publicBaseUrl, parsed.key);
}
