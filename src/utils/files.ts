export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "");
}

/**
 * Saves a file with the browser's save dialog, or as a download where there is none.
 * Returns false if the user cancelled the save dialog. Browsers that download instead
 * cannot report a cancel, so there it always returns true.
 */
export async function saveBlobToLocalFile(
  data: Blob | Promise<Blob> | Response,
  fileName: string,
  options: { mimeTypes?: string[]; extensions?: string[] } = {},
): Promise<boolean> {
  const { fileSave } = await import("browser-fs-access");
  try {
    await fileSave(data, { fileName, ...options });
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return false;
    } else {
      throw error;
    }
  }
}
