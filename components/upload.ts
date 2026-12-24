/*
 * Sending photos (or a PDF) to a record.
 *
 * Photos are shrunk in the browser before upload: a 12-megapixel phone photo
 * becomes a ~2560px JPEG of a few hundred KB. That keeps uploads quick on a
 * phone, and it also turns an iPhone's HEIC into a JPEG, which the server's
 * image library may not be able to read. The server re-encodes anyway and drops
 * all metadata, including GPS.
 */

const MAX_EDGE = 2560;

async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86),
    );
    return blob ?? file;
  } catch {
    // The browser could not decode it; let the server try.
    return file;
  }
}

export const UPLOAD_FAILED = "Couldn’t upload. Try again.";

/** Throws with something to show the person when one is refused. */
export async function uploadFiles(owner: string, files: File[]) {
  for (const file of files) {
    const body = new FormData();
    const shrunk = await shrink(file);
    const name =
      shrunk === file ? file.name : file.name.replace(/\.\w+$/, "") + ".jpg";
    body.append("file", shrunk, name);
    const res = await fetch(`/api/files?owner=${encodeURIComponent(owner)}`, {
      method: "POST",
      body,
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? UPLOAD_FAILED);
    }
  }
}
