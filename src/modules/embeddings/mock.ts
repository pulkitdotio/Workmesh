import { createHash } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import {
  embeddingSpace,
  normalizeVector,
  type EmbeddingProvider,
  type EmbeddingTask,
} from "./provider";
// Reproducible lexical fixture, not production semantic relevance.
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = "mock";
  readonly model = "mock-token-hash-v1";
  readonly space = embeddingSpace(this.name, this.model);
  async embed(
    texts: readonly string[],
    task: EmbeddingTask,
    signal: AbortSignal,
  ) {
    if (signal.aborted) throw new ApiError("EMBEDDING_TIMEOUT");
    if (!["RETRIEVAL_QUERY", "RETRIEVAL_DOCUMENT"].includes(task))
      throw new ApiError("INVALID_REQUEST");
    return texts.map((text) => {
      const vector = Array<number>(768).fill(0),
        tokens = text
          .normalize("NFKC")
          .toLowerCase()
          .match(/[\p{L}\p{N}]+/gu) ?? [text];
      for (const token of tokens) {
        const hash = createHash("sha256").update(token).digest();
        const index = hash.readUInt16LE(0) % 768;
        vector[index]! += hash[2]! & 1 ? 1 : -1;
      }
      if (Math.hypot(...vector) === 0) vector[0] = 1;
      return normalizeVector(vector);
    });
  }
}
