/**
 * Wire format of a cloud-shared scenario, used by both the browser
 * (src/utils/shareCrypto.ts) and the share function (functions/share.ts).
 * Keep this module free of imports so the function bundle stays small.
 *
 * Layout: MAGIC (4 bytes) | IV (12 bytes) | AES-GCM ciphertext + tag (16 bytes).
 */

/** "OMS1": ORBAT Mapper Share, format version 1. */
export const SHARE_BLOB_MAGIC = new Uint8Array([0x4f, 0x4d, 0x53, 0x31]);
export const SHARE_BLOB_IV_LENGTH = 12;
const TAG_LENGTH = 16;
const MIN_LENGTH = SHARE_BLOB_MAGIC.length + SHARE_BLOB_IV_LENGTH + TAG_LENGTH;

/**
 * True if the bytes carry the share blob prefix. This cannot prove the data is
 * encrypted, but it rules out plaintext JSON uploads.
 */
export function isShareBlob(bytes: Uint8Array): boolean {
  if (bytes.length < MIN_LENGTH) return false;
  return SHARE_BLOB_MAGIC.every((b, i) => bytes[i] === b);
}
