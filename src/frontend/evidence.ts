import type { Document, Schema } from "./api/types";
export type Evidence = Pick<
  Schema<"SearchResult">,
  | "documentId"
  | "chunkId"
  | "title"
  | "excerpt"
  | "contentHash"
  | "contentVersion"
>;
export function currentEvidence(source: Evidence, document: Document) {
  return (
    source.documentId === document.id &&
    source.title === document.title &&
    source.contentVersion === document.contentVersion &&
    source.contentHash === document.contentHash &&
    document.indexStatus === "indexed" &&
    source.excerpt.trim().length > 0 &&
    document.body.includes(source.excerpt)
  );
}
