import { COMMENT_IMAGE_MAX_BYTES, COMMENT_IMAGE_MAX_EDGE } from "@/lib/comment-image";

const COMMENT_SOURCE_MAX_BYTES = 8 * 1024 * 1024;
const COMMENT_SOURCE_MAX_PIXELS = 16_000_000;

export async function prepareCommentImage(file: File): Promise<Blob> {
  if (file.size < 1 || file.size > COMMENT_SOURCE_MAX_BYTES) {
    throw new Error("too_large");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("unreadable");
  }
  try {
    if (
      bitmap.width < 1 ||
      bitmap.height < 1 ||
      bitmap.width * bitmap.height > COMMENT_SOURCE_MAX_PIXELS
    ) {
      throw new Error("too_large");
    }
    const scale = Math.min(
      COMMENT_IMAGE_MAX_EDGE / bitmap.width,
      COMMENT_IMAGE_MAX_EDGE / bitmap.height,
      1
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("unreadable");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await canvasToWebp(canvas, 0.8);
    if (blob.size <= COMMENT_IMAGE_MAX_BYTES) return blob;
    throw new Error("too_large");
  } finally {
    bitmap.close();
  }
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.type !== "image/webp") {
          reject(new Error("unreadable"));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality
    );
  });
}

const ALBUM_IMAGE_MAX_EDGE = 1600;

export async function prepareAlbumImage(file: File): Promise<File> {
  if (file.size < 1 || file.size > COMMENT_SOURCE_MAX_BYTES) {
    throw new Error("too_large");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("unreadable");
  }
  try {
    if (
      bitmap.width < 1 ||
      bitmap.height < 1 ||
      bitmap.width * bitmap.height > COMMENT_SOURCE_MAX_PIXELS
    ) {
      throw new Error("too_large");
    }
    const scale = Math.min(
      ALBUM_IMAGE_MAX_EDGE / bitmap.width,
      ALBUM_IMAGE_MAX_EDGE / bitmap.height,
      1
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("unreadable");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result || result.type !== "image/jpeg") {
            reject(new Error("unreadable"));
            return;
          }
          resolve(result);
        },
        "image/jpeg",
        0.85
      );
    });
    return new File([blob], "album.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

export function compressImage(
  file: File,
  { maxWidth, maxHeight, quality = 0.85 }: { maxWidth: number; maxHeight: number; quality?: number }
): Promise<File> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    const releaseUrl = () => URL.revokeObjectURL(objectUrl);

    image.onload = () => {
      releaseUrl();
      const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Image compression is unavailable"));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Compression failed"));
            return;
          }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
        },
        "image/jpeg",
        quality
      );
    };
    image.onerror = () => {
      releaseUrl();
      reject(new Error("Could not read image"));
    };
    image.src = objectUrl;
  });
}
