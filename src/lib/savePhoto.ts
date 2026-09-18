/**
 * Save a photo to the phone's photo library.
 *
 * A web page cannot write to the camera roll directly, so we hand the image to
 * the operating system: on phones the share sheet offers "Save Image" / "Save to
 * Photos", and everywhere else we fall back to a plain download.
 */
export type SaveOutcome = "shared" | "downloaded" | "cancelled";

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(",");
  const type = /:(.*?);/.exec(head ?? "")?.[1] ?? "image/jpeg";
  const binary = atob(body ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

async function toBlob(source: string): Promise<Blob> {
  if (source.startsWith("data:")) return dataUrlToBlob(source);
  const response = await fetch(source);
  if (!response.ok) throw new Error("Could not read that photo");
  return await response.blob();
}

/** Save one image. Call from a click handler so the share sheet is allowed. */
export async function savePhotoToDevice(source: string, filename: string): Promise<SaveOutcome> {
  const blob = await toBlob(source);
  const type = blob.type || "image/jpeg";
  const file = new File([blob], filename, { type });

  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
      // Share sheet unavailable for this content — fall through to a download.
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}

export type SaveManyResult = { outcome: SaveOutcome; saved: number };

/**
 * Save several images at once. Phones accept a whole batch in one share sheet,
 * so the user taps "Save Image" a single time and every photo lands in their
 * library. If batching is unsupported we download each file instead.
 */
export async function savePhotosToDevice(
  items: { source: string; filename: string }[],
): Promise<SaveManyResult> {
  if (items.length === 0) return { outcome: "cancelled", saved: 0 };

  const files = await Promise.all(
    items.map(async ({ source, filename }) => {
      const blob = await toBlob(source);
      return new File([blob], filename, { type: blob.type || "image/jpeg" });
    }),
  );

  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && nav.canShare?.({ files })) {
    try {
      await nav.share({ files });
      return { outcome: "shared", saved: files.length };
    } catch (error) {
      if ((error as Error).name === "AbortError") return { outcome: "cancelled", saved: 0 };
      // Batch share refused — fall through to individual saves.
    }
  }

  let saved = 0;
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    saved += 1;
    // Give the browser a beat between downloads so none are dropped.
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return { outcome: "downloaded", saved };
}

export function photoFilename(label: string, angle: string) {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `cardex-${slug || "car"}-${angle}.jpg`;
}
