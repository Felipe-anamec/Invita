const CLOUDFLARE_SCRIPT_SOURCE = "https://challenges.cloudflare.com";

// next.config compiles this file without resolving @/ aliases, so the R2
// origins stay here instead of importing lib/r2.ts.
function r2MediaOrigins(): { image: string[]; connect: string[] } {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !publicBaseUrl) return { image: [], connect: [] };
  try {
    const url = new URL(publicBaseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
      return { image: [], connect: [] };
    }
    const image = url.origin;
    const connect = `https://${accountId}.r2.cloudflarestorage.com`;
    return { image: [image], connect: image === connect ? [connect] : [connect, image] };
  } catch {
    return { image: [], connect: [] };
  }
}

export function buildContentSecurityPolicy({
  nonce,
  isDev = process.env.NODE_ENV === "development",
}: {
  nonce?: string;
  isDev?: boolean;
} = {}): string {
  const scriptSources = ["'self'"];

  if (nonce) {
    scriptSources.push(`'nonce-${nonce}'`, "'strict-dynamic'");
  }

  scriptSources.push(CLOUDFLARE_SCRIPT_SOURCE);

  if (isDev) {
    scriptSources.push("'unsafe-eval'");
  }

  const media = r2MediaOrigins();

  return [
    "default-src 'self'",
    "base-uri 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${media.image.length ? ` ${media.image.join(" ")}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${media.connect.length ? ` ${media.connect.join(" ")}` : ""}`,
    "frame-src https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
  ].join("; ");
}
