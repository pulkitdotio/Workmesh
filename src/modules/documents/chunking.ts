import { createHash } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
export const DOCUMENT_LIMITS = {
  body: 20000,
  bodyBytes: 40000,
  chunks: 32,
  chunk: 900,
  chunkBytes: 1800,
  overlap: 80,
  workspaceDocuments: 200,
} as const;
export const CHUNKER_VERSION = "paragraph-v1";
export const contentHash = (value: string) =>
  createHash("sha256").update(value, "utf8").digest("hex");
export function validText(value: string) {
  return (
    value.isWellFormed() && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
  );
}
export function chunkDocument(body: string) {
  if (
    !body.trim() ||
    body.length > DOCUMENT_LIMITS.body ||
    Buffer.byteLength(body) > DOCUMENT_LIMITS.bodyBytes ||
    !validText(body)
  )
    throw new ApiError("INVALID_REQUEST");
  const chars = Array.from(body),
    chunks: { chunkIndex: number; chunkText: string; contentHash: string }[] =
      [];
  let start = 0;
  while (start < chars.length) {
    let end = start,
      units = 0,
      bytes = 0;
    while (
      end < chars.length &&
      units + chars[end]!.length <= DOCUMENT_LIMITS.chunk &&
      bytes + Buffer.byteLength(chars[end]!) <= DOCUMENT_LIMITS.chunkBytes
    ) {
      units += chars[end]!.length;
      bytes += Buffer.byteLength(chars[end]!);
      end++;
    }
    if (end < chars.length) {
      const text = chars.slice(start, end).join("");
      const boundary = Math.max(
        text.lastIndexOf("\n\n"),
        text.lastIndexOf("\n#"),
      );
      if (boundary >= Math.floor(text.length * 0.85))
        end = start + Array.from(text.slice(0, boundary + 1)).length;
    }
    const text = chars.slice(start, end).join("").trim();
    if (text)
      chunks.push({
        chunkIndex: chunks.length,
        chunkText: text,
        contentHash: contentHash(text),
      });
    if (chunks.length > DOCUMENT_LIMITS.chunks)
      throw new ApiError("INVALID_REQUEST");
    if (end === chars.length) break;
    start = Math.max(start + 1, end - DOCUMENT_LIMITS.overlap);
  }
  return chunks;
}
