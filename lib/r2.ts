import { createHash, createHmac } from "crypto";
import { COMMENT_IMAGE_CONTENT_TYPE } from "@/lib/comment-image";

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
};

const ACCOUNT_ID = /^[a-f0-9]{32}$/i;

export function readR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucket = process.env.R2_BUCKET?.trim() ?? "";
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) return null;
  if (!ACCOUNT_ID.test(accountId)) return null;
  if (!/^[a-z0-9][a-z0-9.-]{1,62}$/i.test(bucket)) return null;
  try {
    const url = new URL(publicBaseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
      return null;
  } catch {
    return null;
  }
  return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl };
}

export function r2MediaOrigins(config: R2Config | null = readR2Config()): {
  image: string[];
  connect: string[];
} {
  if (!config) return { image: [], connect: [] };
  const image = new URL(config.publicBaseUrl).origin;
  const connect = `https://${config.accountId}.r2.cloudflarestorage.com`;
  return {
    image: [image],
    connect: image === connect ? [connect] : [connect, image],
  };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodePath(value: string): string {
  return value.split("/").map(encodeRfc3986).join("/");
}

function signingKey(secretAccessKey: string, dateStamp: string): Buffer {
  const dateKey = createHmac("sha256", `AWS4${secretAccessKey}`).update(dateStamp).digest();
  const regionKey = createHmac("sha256", dateKey).update("auto").digest();
  const serviceKey = createHmac("sha256", regionKey).update("s3").digest();
  return createHmac("sha256", serviceKey).update("aws4_request").digest();
}

function amzTimestamp(now: Date): { amzDate: string; dateStamp: string } {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

export function presignR2Put(
  config: R2Config,
  key: string,
  contentLength: number,
  expiresSeconds: number,
  now = new Date()
): string {
  const { amzDate, dateStamp } = amzTimestamp(now);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodePath(config.bucket)}/${encodePath(key)}`;
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const credential = `${config.accessKeyId}/${credentialScope}`;
  const signedHeaders = "content-length;content-type;host";
  const canonicalQuery = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Content-Sha256", "UNSIGNED-PAYLOAD"],
    ["X-Amz-Credential", credential],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresSeconds)],
    ["X-Amz-SignedHeaders", signedHeaders],
  ]
    .map(([name, value]) => [encodeRfc3986(name), encodeRfc3986(value)] as const)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join("&");
  const canonicalHeaders = `content-length:${contentLength}\ncontent-type:${COMMENT_IMAGE_CONTENT_TYPE}\nhost:${host}\n`;
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");
  const signature = createHmac("sha256", signingKey(config.secretAccessKey, dateStamp))
    .update(stringToSign)
    .digest("hex");
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function headR2Object(
  config: R2Config,
  key: string
): Promise<{ contentType: string | null; contentLength: number | null } | null> {
  const now = new Date();
  const { amzDate, dateStamp } = amzTimestamp(now);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodePath(config.bucket)}/${encodePath(key)}`;
  const payloadHash = createHash("sha256").update("").digest("hex");
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const canonicalRequest = [
    "HEAD",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");
  const signature = createHmac("sha256", signingKey(config.secretAccessKey, dateStamp))
    .update(stringToSign)
    .digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const response = await fetch(`https://${host}${canonicalUri}`, {
    method: "HEAD",
    headers: {
      authorization,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    },
  });
  if (!response.ok) return null;
  const lengthHeader = response.headers.get("content-length");
  const contentLength = lengthHeader === null ? null : Number(lengthHeader);
  return {
    contentType: response.headers.get("content-type"),
    contentLength: Number.isInteger(contentLength) ? contentLength : null,
  };
}
