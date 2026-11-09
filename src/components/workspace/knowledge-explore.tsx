"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
import type { Schema } from "@/frontend/api/types";
import { currentEvidence, type Evidence } from "@/frontend/evidence";
import { dateTime, useAction } from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import {
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  LinkButton,
  Loading,
  Modal,
  Panel,
  TextField,
} from "./ui";

type Result =
  | { kind: "search"; data: Schema<"Search"> }
  | { kind: "ask"; data: Schema<"Answer"> };
export function KnowledgeExplore({ mode }: { mode: "search" | "ask" }) {
  const { workspace, base } = useWorkspace();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(5);
  const [requested, setRequested] = useState("");
  const [finishedAt, setFinishedAt] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [source, setSource] = useState<Evidence | null>(null);
  const submit = useAction(
    async () =>
      mode === "search"
        ? {
            kind: "search" as const,
            data: (
              await api.search(workspace.id, { query: query.trim(), limit })
            ).data,
          }
        : {
            kind: "ask" as const,
            data: (await api.ask(workspace.id, { query: query.trim(), limit }))
              .data,
          },
    (value) => {
      setResult(value);
      setRequested(query.trim());
      setFinishedAt(new Date().toISOString());
    },
  );
  return (
    <div className="aw-stack">
      <Panel
        title={mode === "search" ? "Search knowledge" : "Ask your workspace"}
        description={
          mode === "search"
            ? "Find relevant passages in indexed workspace documents."
            : "Answers quote indexed workspace sources. Open each citation to verify its current document."
        }
      >
        <form
          className="aw-form"
          onSubmit={(event) => {
            event.preventDefault();
            setResult(null);
            setSource(null);
            void submit.run();
          }}
        >
          <div className="aw-explore-form">
            <TextField
              label={mode === "search" ? "Search query" : "Your question"}
              type={mode === "search" ? "search" : "text"}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              required
              maxLength={500}
              disabled={submit.pending}
            />
            <Field label={mode === "search" ? "Result limit" : "Source limit"}>
              {(id) => (
                <select
                  id={id}
                  className="aw-select"
                  value={limit}
                  onChange={(event) => setLimit(Number(event.target.value))}
                  disabled={submit.pending}
                >
                  {(mode === "search" ? [5, 10, 20] : [1, 3, 5]).map(
                    (value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ),
                  )}
                </select>
              )}
            </Field>
            <Button
              type="submit"
              pending={submit.pending}
              disabled={!query.trim()}
            >
              {mode === "search" ? "Search documents" : "Ask knowledge"}
            </Button>
          </div>
          <ErrorNotice error={submit.error} />
        </form>
        <p
          className={
            submit.pending ? "aw-muted aw-list-note" : "aw-visually-hidden"
          }
          role="status"
          aria-atomic="true"
        >
          {submit.pending
            ? mode === "search"
              ? "Searching current indexed sources…"
              : "Retrieving evidence and checking the answer…"
            : result
              ? !result.data.hasEvidence
                ? "No matching indexed evidence."
                : result.kind === "search"
                  ? `Search complete. ${result.data.results.length} ${result.data.results.length === 1 ? "result" : "results"}.`
                  : `Answer ready. ${result.data.citations.length} ${result.data.citations.length === 1 ? "source" : "sources"}.`
              : ""}
        </p>
      </Panel>
      {!result && !submit.pending && !submit.error && (
        <div className="aw-quiet-start">
          <p>
            {mode === "search"
              ? "Search begins with indexed documents."
              : "Every answer begins with workspace evidence."}
          </p>
          <Link className="aw-link" href={`${base}/knowledge`}>
            View documents and index status
          </Link>
        </div>
      )}
      {result && (
        <Panel
          title={
            result.kind === "search" ? "Search results" : "Grounded answer"
          }
        >
          <div className="aw-result-context">
            <p>
              {result.kind === "search" ? "Results for" : "Question"}:{" "}
              <strong>{requested}</strong>
            </p>
            <span>
              {dateTime(finishedAt)} ·{" "}
              {result.data.provider === "mock"
                ? "Mock provider"
                : result.data.provider === "none"
                  ? "No generation provider used"
                  : `Gemini · ${result.data.model}`}
            </span>
          </div>
          {result.kind === "search" ? (
            !result.data.hasEvidence ? (
              <EmptyState
                title="No matching indexed evidence"
                description="Try different words, or index a document that contains the information."
              />
            ) : (
              <ul className="aw-search-results">
                {result.data.results.map((item) => (
                  <li key={item.chunkId}>
                    <div className="aw-list-row">
                      <h3>{item.title}</h3>
                      <Badge value={`Version ${item.contentVersion}`} />
                    </div>
                    <blockquote className="aw-source-excerpt">
                      {item.excerpt}
                    </blockquote>
                    <div className="aw-inline-actions">
                      <Button
                        variant="secondary"
                        onClick={() => setSource(item)}
                      >
                        View source
                      </Button>
                      <Link
                        className="aw-link"
                        href={`${base}/knowledge/documents/${item.documentId}`}
                      >
                        Open document
                      </Link>
                    </div>
                    <details className="aw-details">
                      <summary>Retrieval details</summary>
                      <p>
                        Similarity {item.score.toFixed(3)} · Chunk{" "}
                        {item.chunkIndex + 1} · Version {item.contentVersion}
                      </p>
                    </details>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="aw-stack">
              <div className="aw-inline-actions">
                <Badge value={result.data.mode} />
                <span className="aw-muted">
                  {result.data.hasEvidence
                    ? "Quoted from indexed workspace documents"
                    : "No supporting evidence found"}
                </span>
              </div>
              <p className="aw-prose aw-preserve">{result.data.answer}</p>
              {result.data.citations.length > 0 && (
                <div>
                  <h3>Sources</h3>
                  <ol className="aw-citations">
                    {result.data.citations.map((citation, index) => (
                      <li key={citation.chunkId}>
                        <h4>
                          {index + 1}. {citation.title}
                        </h4>
                        <blockquote className="aw-source-excerpt">
                          {citation.excerpt}
                        </blockquote>
                        <div className="aw-inline-actions">
                          <Button
                            variant="secondary"
                            onClick={() => setSource(citation)}
                          >
                            View source {index + 1}
                          </Button>
                          <span className="aw-muted">
                            Version {citation.contentVersion}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </Panel>
      )}
      {source && (
        <SourceView
          key={source.chunkId}
          source={source}
          onClose={() => setSource(null)}
          invalidateResult={() => setResult(null)}
        />
      )}
    </div>
  );
}

function SourceView({
  source,
  onClose,
  invalidateResult,
}: {
  source: Evidence;
  onClose: () => void;
  invalidateResult: () => void;
}) {
  const { workspace, base, refreshWorkspace } = useWorkspace();
  const current = useQuery({
    queryKey: [
      "workspace",
      workspace.id,
      "source",
      source.documentId,
      source.chunkId,
      source.contentVersion,
      source.contentHash,
    ],
    queryFn: ({ signal }) =>
      api.document(workspace.id, source.documentId, signal),
    staleTime: 0,
    refetchOnMount: "always",
    select: (response) => {
      if (!currentEvidence(source, response.data))
        throw new ClientError(
          "AI_EVIDENCE_SUPERSEDED",
          "This source has changed or is no longer indexed. Run the search or question again for current evidence.",
          409,
        );
      return response.data;
    },
  });
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          if (current.isError) {
            invalidateResult();
            if (
              current.error instanceof ClientError &&
              [403, 404].includes(current.error.status)
            )
              refreshWorkspace();
          }
          onClose();
        }
      }}
      title="Verify source"
      description={source.title}
      drawer
      onCloseFocus={() => document.getElementById("workspace-main")?.focus()}
    >
      {current.isFetching || current.isPending ? (
        <Loading label="Checking the current authorized source" />
      ) : current.isError || !current.data ? (
        <div className="aw-stack">
          <ErrorNotice error={current.error} />
          <Button
            variant="secondary"
            onClick={() => {
              invalidateResult();
              onClose();
            }}
          >
            Discard old results
          </Button>
        </div>
      ) : (
        <div className="aw-stack">
          <div className="aw-inline-actions">
            <Badge value="Current source" tone="green" />
            <span className="aw-muted">
              Version {current.data.contentVersion}
            </span>
          </div>
          <blockquote className="aw-source-excerpt">
            {source.excerpt}
          </blockquote>
          <LinkButton href={`${base}/knowledge/documents/${current.data.id}`}>
            Open full document
          </LinkButton>
          <details className="aw-details" open>
            <summary>Current document text</summary>
            <div className="aw-document-text aw-preserve">
              {current.data.body}
            </div>
          </details>
        </div>
      )}
    </Modal>
  );
}
