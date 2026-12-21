export const COMPLAINT_EVIDENCE_LIMIT = 768 * 1024;
export const COMPLAINT_EVIDENCE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export function evidenceType(bytes: Uint8Array) {
  const matches = (offset: number, signature: number[]) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return { type: "image/png", extension: "png" };
  if (matches(0, [255, 216, 255])) return { type: "image/jpeg", extension: "jpg" };
  if (matches(0, [82, 73, 70, 70]) && matches(8, [87, 69, 66, 80])) return { type: "image/webp", extension: "webp" };
  if (matches(0, [37, 80, 68, 70, 45])) return { type: "application/pdf", extension: "pdf" };
  return null;
}
