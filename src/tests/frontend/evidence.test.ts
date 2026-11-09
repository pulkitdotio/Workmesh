import { describe, expect, it } from "vitest";
import { currentEvidence, type Evidence } from "@/frontend/evidence";
import type { Document } from "@/frontend/api/types";
const source: Evidence = {
  documentId: "one",
  chunkId: "chunk",
  title: "Current source",
  excerpt: "Review before release.",
  contentVersion: 2,
  contentHash: "a".repeat(64),
};
const document = {
  id: "one",
  title: "Current source",
  body: "Review before release. Publish after approval.",
  contentVersion: 2,
  contentHash: "a".repeat(64),
  indexStatus: "indexed",
} as Document;
describe("citation presentation boundary", () => {
  it("rejects a renamed source rather than presenting an obsolete title", () =>
    expect(
      currentEvidence(source, { ...document, title: "Renamed source" }),
    ).toBe(false));
  it("accepts only a matching current indexed document containing the actual quote", () =>
    expect(currentEvidence(source, document)).toBe(true));
  it("rejects another document even when its version and hash match", () =>
    expect(currentEvidence(source, { ...document, id: "other" })).toBe(false));
  it("rejects changed content, version, removed indexing and missing quotations", () => {
    for (const changed of [
      { contentVersion: 3 },
      { contentHash: "b".repeat(64) },
      { indexStatus: "pending" as const },
      { body: "A different source." },
    ])
      expect(currentEvidence(source, { ...document, ...changed })).toBe(false);
  });
});
