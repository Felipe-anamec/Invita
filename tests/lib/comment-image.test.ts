import { describe, expect, it } from "vitest";
import { commentImagePublicUrl, parseCommentImageUrl } from "@/lib/comment-image";
import { presignR2Put, type R2Config } from "@/lib/r2";

const BASE = "https://fotos.example.com";
const EVENT_ID = "cmw5ljlt400027csooz13128p";
const OBJECT_ID = "11111111-1111-4111-8111-111111111111";
const KEY = `comments/${EVENT_ID}/${OBJECT_ID}.webp`;

const config: R2Config = {
  accountId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  accessKeyId: "access-key",
  secretAccessKey: "secret-key",
  bucket: "invita-fotos",
  publicBaseUrl: BASE,
};

describe("comment image urls", () => {
  it("accepts only the public url issued for that event", () => {
    const photoUrl = commentImagePublicUrl(BASE, KEY);
    expect(parseCommentImageUrl(BASE, EVENT_ID, photoUrl)).toEqual({ key: KEY });
  });

  it("rejects another host, another event, and a query string", () => {
    const photoUrl = commentImagePublicUrl(BASE, KEY);
    expect(parseCommentImageUrl("https://otro.example.com", EVENT_ID, photoUrl)).toBeNull();
    expect(parseCommentImageUrl(BASE, "otroevento", photoUrl)).toBeNull();
    expect(parseCommentImageUrl(BASE, EVENT_ID, `${photoUrl}?x=1`)).toBeNull();
    expect(parseCommentImageUrl(BASE, EVENT_ID, "javascript:alert(1)")).toBeNull();
  });
});

describe("R2 upload signature", () => {
  it("presigns a webp put without putting the file in the url", () => {
    const url = new URL(presignR2Put(config, KEY, 1200, 120, new Date("2026-11-12T21:00:00.000Z")));
    expect(url.origin).toBe("https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com");
    expect(url.pathname).toBe(`/invita-fotos/${KEY}`);
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("120");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
    expect(url.search).not.toContain("comentario");
  });
});
