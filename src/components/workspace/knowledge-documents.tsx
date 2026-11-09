"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
import {
  canEdit,
  type Document,
  type DocumentMetadata,
  type Project,
  type Schema,
} from "@/frontend/api/types";
import {
  dateTime,
  shortDate,
  shortId,
  useAction,
  useInvalidateWorkspace,
  useNow,
  usePaged,
} from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useNotice } from "./providers";
import {
  BackLink,
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  LinkButton,
  LoadMore,
  Loading,
  PageHeading,
  Panel,
  PermissionState,
  TextField,
} from "./ui";
import { ConfirmDelete } from "./work-forms";
import { KnowledgeExplore } from "./knowledge-explore";

export function KnowledgeScreen({
  view = "documents",
  documentId,
}: {
  view?: string;
  documentId?: string;
}) {
  const { workspace, base } = useWorkspace();
  return (
    <>
      <PageHeading
        title="Knowledge"
        description="Shared documents and answers grounded in your workspace sources."
        action={
          canEdit(workspace.role) && view !== "new" ? (
            <LinkButton href={`${base}/knowledge/new`} variant="primary">
              <PlusIcon size={18} aria-hidden="true" />
              Create document
            </LinkButton>
          ) : undefined
        }
      />
      <nav className="aw-tabs" aria-label="Knowledge views">
        {[
          ["documents", "Documents", ""],
          ["search", "Search", "/search"],
          ["ask", "Ask knowledge", "/ask"],
        ].map(([key, title, path]) => (
          <Link
            key={key}
            href={`${base}/knowledge${path}`}
            aria-current={view === key ? "page" : undefined}
          >
            {title}
          </Link>
        ))}
      </nav>
      {view === "new" ? (
        canEdit(workspace.role) ? (
          <DocumentForm />
        ) : (
          <PermissionState
            href={`${base}/knowledge`}
            title="Document changes need a member role"
            description="You can still read and search workspace documents."
          />
        )
      ) : documentId ? (
        <DocumentView key={documentId} documentId={documentId} />
      ) : view === "search" || view === "ask" ? (
        <KnowledgeExplore key={view} mode={view} />
      ) : (
        <DocumentList />
      )}
    </>
  );
}

function DocumentList() {
  const { workspace, base } = useWorkspace();
  const [projectId, setProjectId] = useState("");
  const projects = usePaged<Project>(
    ["workspace", workspace.id, "knowledge-projects"],
    (cursor, signal) =>
      api.projects(workspace.id, { cursor, limit: 50 }, signal),
  );
  const documents = usePaged<DocumentMetadata>(
    ["workspace", workspace.id, "documents", projectId],
    (cursor, signal) =>
      api.documents(
        workspace.id,
        { cursor, limit: 20, projectId: projectId || undefined },
        signal,
      ),
  );
  return (
    <Panel
      title="Documents"
      className="aw-panel-flush"
      action={
        <Button
          variant="ghost"
          onClick={() => {
            void documents.refetch();
          }}
        >
          Refresh documents
        </Button>
      }
    >
      <div className="aw-toolbar">
        <Field label="Linked project">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">All projects</option>
              {projects.items.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {projects.hasNextPage && (
        <LoadMore
          count={projects.items.length}
          noun="filter projects"
          hasNextPage
          pending={projects.isFetchingNextPage}
          onLoad={() => {
            void projects.fetchNextPage();
          }}
          error={projects.pageError}
        />
      )}{" "}
      {projects.isError && (
        <ErrorNotice
          error={projects.error}
          compact
          retry={() => {
            void projects.refetch();
          }}
        />
      )}
      {documents.isPending ? (
        <div className="aw-panel-body">
          <Loading label="Loading documents" />
        </div>
      ) : documents.isError ? (
        <div className="aw-panel-body">
          <ErrorNotice
            error={documents.error}
            retry={() => {
              void documents.refetch();
            }}
          />
        </div>
      ) : !documents.items.length ? (
        <EmptyState
          title={
            projectId
              ? "No documents linked to this project"
              : "No documents yet"
          }
          description={
            projectId
              ? "Choose another project or create a document with this project link."
              : "Create a plain-text or Markdown document, then index it for search and questions."
          }
        />
      ) : (
        <>
          <div className="aw-table-wrap aw-desktop-table">
            <table className="aw-table">
              <caption className="aw-visually-hidden">
                Workspace knowledge documents
              </caption>
              <thead>
                <tr>
                  <th scope="col">Document</th>
                  <th scope="col">Index</th>
                  <th scope="col">Version</th>
                  <th scope="col">Updated</th>
                </tr>
              </thead>
              <tbody>
                {documents.items.map((document) => (
                  <tr key={document.id}>
                    <td>
                      <Link
                        className="aw-row-title"
                        href={`${base}/knowledge/documents/${document.id}`}
                      >
                        {document.title}
                      </Link>
                    </td>
                    <td>
                      <Badge value={document.indexStatus} />
                    </td>
                    <td>{document.contentVersion}</td>
                    <td>{shortDate(document.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="aw-mobile-list">
            {documents.items.map((document) => (
              <li key={document.id}>
                <Link
                  className="aw-row-title"
                  href={`${base}/knowledge/documents/${document.id}`}
                >
                  {document.title}
                </Link>
                <div className="aw-mobile-meta">
                  <Badge value={document.indexStatus} />
                  <span>Version {document.contentVersion}</span>
                  <span>Updated {shortDate(document.updatedAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <LoadMore
        count={documents.items.length}
        noun="documents"
        hasNextPage={documents.hasNextPage}
        pending={documents.isFetchingNextPage}
        onLoad={() => {
          void documents.fetchNextPage();
        }}
        error={documents.pageError}
      />
    </Panel>
  );
}

function DocumentView({ documentId }: { documentId: string }) {
  const { workspace, base } = useWorkspace();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [receipt, setReceipt] = useState<Schema<"IndexResult"> | null>(null);
  const now = useNow();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notice = useNotice();
  const document = useQuery({
    queryKey: ["workspace", workspace.id, "document", documentId],
    queryFn: ({ signal }) => api.document(workspace.id, documentId, signal),
  });
  const index = useAction(
    () => api.reindex(workspace.id, documentId),
    (result) => {
      setReceipt(result.data);
      void invalidate();
      notice(
        result.data.alreadyIndexed
          ? "Document index is already current"
          : "Document indexed",
      );
    },
  );
  if (document.isPending) return <Loading label="Loading document" />;
  if (document.isError || !document.data)
    return (
      <ErrorNotice
        error={document.error}
        retry={() => {
          void document.refetch();
        }}
      />
    );
  const value = document.data.data;
  const busy =
    value.indexStatus === "indexing" &&
    !!value.indexLeaseExpiresAt &&
    Date.parse(value.indexLeaseExpiresAt) > now;
  if (editing && canEdit(workspace.role))
    return (
      <DocumentForm
        key={value.id}
        document={value}
        onCancel={() => setEditing(false)}
        onDone={() => {
          setEditing(false);
          setReceipt(null);
        }}
      />
    );
  return (
    <>
      <BackLink href={`${base}/knowledge`}>All documents</BackLink>
      <div className="aw-document-layout">
        <article>
          <div className="aw-document-heading">
            <h2>{value.title}</h2>
            <div className="aw-inline-actions aw-muted">
              <Badge value={value.indexStatus} />
              <span>Version {value.contentVersion}</span>
              <time dateTime={value.updatedAt}>
                Updated {dateTime(value.updatedAt)}
              </time>
            </div>
          </div>
          <div className="aw-document-text aw-preserve">{value.body}</div>
        </article>
        <aside className="aw-document-tools" aria-label="Document actions">
          <Panel title="Document index">
            <div className="aw-stack-sm">
              <p className="aw-muted">
                Index the current version before using it in search and answers.
              </p>
              {value.indexStatus === "pending" && (
                <p>
                  Changes are saved. The current version has not been indexed.
                </p>
              )}
              {value.indexStatus === "indexing" && (
                <p role="status">
                  An indexing request is in progress. Refresh status to check
                  completion.
                </p>
              )}
              {value.indexStatus === "failed" && (
                <p className="aw-info aw-warning">
                  Indexing failed
                  {value.indexErrorCode
                    ? ` · ${value.indexErrorCode.replaceAll("_", " ").toLowerCase()}`
                    : ""}
                  . Your saved document is available. Retry indexing when ready.
                </p>
              )}
              {value.indexStatus === "indexed" && (
                <>
                  <p>{value.indexedChunkCount} indexed chunks</p>
                  <p className="aw-muted">
                    {value.indexProvider === "mock"
                      ? "Mock embeddings"
                      : `Gemini embeddings · ${value.indexModel}`}
                  </p>
                  <p className="aw-muted">
                    Indexed {dateTime(value.indexedAt)}
                  </p>
                </>
              )}
              {index.pending && (
                <p role="status">Indexing the saved version…</p>
              )}
              <ErrorNotice error={index.error} />
              {receipt && receipt.contentVersion === value.contentVersion && (
                <p className="aw-info aw-success">
                  {receipt.alreadyIndexed
                    ? "Index already current"
                    : "Index ready"}{" "}
                  · Version {receipt.contentVersion} · {receipt.chunkCount}{" "}
                  chunks ·{" "}
                  {receipt.provider === "mock"
                    ? "Mock embeddings"
                    : receipt.model}
                </p>
              )}
              <div className="aw-stack-sm">
                {canEdit(workspace.role) && (
                  <Button
                    pending={index.pending}
                    disabled={busy}
                    onClick={() => {
                      setReceipt(null);
                      void index.run();
                    }}
                  >
                    {value.indexStatus === "indexed"
                      ? "Reindex document"
                      : "Index document"}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={document.isFetching}
                  onClick={() => {
                    void document.refetch();
                  }}
                >
                  Refresh status
                </Button>
              </div>
            </div>
          </Panel>
          {value.projectId && (
            <LinkButton href={`${base}/projects/${value.projectId}`}>
              Open linked project
            </LinkButton>
          )}
          {canEdit(workspace.role) && (
            <>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Edit document
              </Button>
              <ConfirmDelete
                name={value.title}
                title="Delete this document?"
                description="Removes the document and its indexed chunks. Existing citations will no longer be available."
                buttonText="Delete document"
                action={() => api.deleteDocument(workspace.id, documentId)}
                onDone={() => {
                  void invalidate();
                  notice("Document deleted");
                  router.push(`${base}/knowledge`);
                }}
              />
            </>
          )}
        </aside>
      </div>
    </>
  );
}

const documentRevision = (document: Document) =>
  JSON.stringify([
    document.contentVersion,
    document.contentHash,
    document.title,
    document.projectId,
  ]);

function DocumentForm({
  document,
  onCancel,
  onDone,
}: {
  document?: Document;
  onCancel?: () => void;
  onDone?: () => void;
}) {
  const { workspace, base } = useWorkspace();
  const router = useRouter();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notice = useNotice();
  const [title, setTitle] = useState(document?.title ?? "");
  const [body, setBody] = useState(document?.body ?? "");
  const [projectId, setProjectId] = useState(document?.projectId ?? "");
  const [baseline, setBaseline] = useState(
    document ? documentRevision(document) : undefined,
  );
  const changed = !!document && documentRevision(document) !== baseline;
  const projects = usePaged<Project>(
    ["workspace", workspace.id, "knowledge-projects"],
    (cursor, signal) =>
      api.projects(workspace.id, { cursor, limit: 50 }, signal),
  );
  const tooLarge = new TextEncoder().encode(body).length > 40000;
  const save = useAction(
    async () => {
      try {
        if (document) {
          const current = (await api.document(workspace.id, document.id)).data;
          if (documentRevision(current) !== baseline)
            throw new ClientError(
              "RECORD_CHANGED",
              "This document changed. Your draft was kept. Review the current saved version before saving.",
              409,
            );
        }
        return await (document
          ? api.updateDocument(workspace.id, document.id, {
              title: title.trim(),
              body,
              projectId: projectId || null,
            })
          : api.createDocument(workspace.id, {
              title: title.trim(),
              body,
              projectId: projectId || null,
            }));
      } finally {
        void invalidate();
      }
    },
    (result) => {
      notice(
        document
          ? result.data.contentVersion > document.contentVersion
            ? "Document saved; reindex the new version"
            : "Document saved"
          : "Document created",
      );
      if (onDone) onDone();
      else router.push(`${base}/knowledge/documents/${result.data.id}`);
    },
  );
  return (
    <Panel
      title={document ? "Edit document" : "Create document"}
      description="Plain text or Markdown. HTML is shown as text."
    >
      <form
        className="aw-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!tooLarge && !changed) void save.run();
        }}
      >
        {changed && document && (
          <div className="aw-info aw-warning" role="alert">
            <p>
              This document changed while you were editing. Your draft is
              retained.
            </p>
            <details className="aw-details">
              <summary>Current saved version {document.contentVersion}</summary>
              <p className="aw-preserve">
                {document.title}
                {"\n\n"}
                {document.body}
              </p>
            </details>
            <div className="aw-inline-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setTitle(document.title);
                  setBody(document.body);
                  setProjectId(document.projectId ?? "");
                  setBaseline(documentRevision(document));
                  save.clearError();
                }}
              >
                Load current values
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setBaseline(documentRevision(document));
                  save.clearError();
                }}
              >
                Keep my draft
              </Button>
            </div>
          </div>
        )}
        <TextField
          label="Document title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          maxLength={180}
          autoFocus
        />
        <Field label="Linked project">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">Workspace document · no project link</option>
              {projectId &&
                !projects.items.some((project) => project.id === projectId) && (
                  <option value={projectId}>
                    Linked project · {shortId(projectId)}
                  </option>
                )}
              {projects.items.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {projects.hasNextPage && (
          <LoadMore
            count={projects.items.length}
            noun="projects"
            hasNextPage
            pending={projects.isFetchingNextPage}
            onLoad={() => {
              void projects.fetchNextPage();
            }}
            error={projects.pageError}
          />
        )}{" "}
        {projects.isError && (
          <ErrorNotice
            error={projects.error}
            compact
            retry={() => {
              void projects.refetch();
            }}
          />
        )}
        <Field
          label="Document content"
          hint={
            document
              ? "Content changes invalidate indexed evidence. Reindex after editing."
              : "Save first, then index the document to make it available to search and questions."
          }
          error={
            tooLarge
              ? "This document is too large. Shorten the text before saving."
              : undefined
          }
        >
          {(id, description) => (
            <textarea
              id={id}
              aria-describedby={description}
              aria-invalid={tooLarge || undefined}
              className="aw-textarea aw-document-editor"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              required
              maxLength={20000}
            />
          )}
        </Field>
        <p className="aw-muted">
          {body.length.toLocaleString()} / 20,000 characters
        </p>
        <ErrorNotice error={save.error} />
        <div className="aw-form-actions">
          <Button
            variant="secondary"
            disabled={save.pending}
            onClick={() => {
              if (onCancel) onCancel();
              else router.push(`${base}/knowledge`);
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            pending={save.pending}
            disabled={changed || tooLarge || !body.trim() || !title.trim()}
          >
            {document ? "Save document" : "Create document"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
