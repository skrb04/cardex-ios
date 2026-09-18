import { Capacitor } from "@capacitor/core";

/** True only inside the installed iOS/Android shell, false in any browser. */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function nativePlatform(): "ios" | "android" | "web" {
  try {
    const p = Capacitor.getPlatform();
    return p === "ios" || p === "android" ? p : "web";
  } catch {
    return "web";
  }
}

/**
 * Capture a photo with the native camera and return it as a File, so it can be
 * handed to the same upload path the web file input uses.
 * Returns null when not running natively or the user cancels.
 */
export async function takeNativePhoto(): Promise<File | null> {
  if (!isNativeApp()) return null;
  try {
    const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
    const photo = await Camera.getPhoto({
      quality: 88,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera,
      saveToGallery: false,
    });
    if (!photo.webPath) return null;
    const blob = await (await fetch(photo.webPath)).blob();
    const ext = photo.format || "jpeg";
    return new File([blob], `cardex-${Date.now()}.${ext}`, {
      type: blob.type || `image/${ext}`,
    });
  } catch {
    return null;
  }
}
