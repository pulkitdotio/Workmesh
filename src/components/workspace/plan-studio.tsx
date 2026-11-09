"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SparkleIcon } from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import { canAdmin, type Schema } from "@/frontend/api/types";
import {
  dateTime,
  label,
  shortId,
  useAction,
  useInvalidateWorkspace,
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
  Modal,
  PageHeading,
  Panel,
  PermissionState,
} from "./ui";

export function PlanStudio({ proposalId }: { proposalId?: string }) {
  const { workspace, base } = useWorkspace();
  if (!canAdmin(workspace.role))
    return (
      <PermissionState
        href={base}
        title="Plan Studio needs an owner or admin"
        description="Project work remains available to your workspace role."
      />
    );
  return proposalId ? (
    <>
      <BackLink href={`${base}/plan-studio`}>All proposals</BackLink>
      <PageHeading
        title="Review plan proposal"
        description="Inspect the stored tasks and dependencies before deciding."
      />
      <ProposalReview key={proposalId} proposalId={proposalId} />
    </>
  ) : (
    <StudioContent />
  );
}
function StudioContent() {
  const { workspace, base } = useWorkspace();
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [status, setStatus] = useState("");
  const invalidate = useInvalidateWorkspace(workspace.id);
  const proposals = usePaged<Schema<"ProposalMetadata">>(
    ["workspace", workspace.id, "proposals", status],
    (cursor, signal) =>
      api.proposals(
        workspace.id,
        { cursor, limit: 20, status: status || undefined },
        signal,
      ),
  );
  const generate = useAction(
    async () => {
      try {
        return await api.generatePlan(workspace.id, {
          brief: brief.trim(),
          targetProjectId: null,
        });
      } finally {
        void invalidate();
      }
    },
    (result) => {
      router.push(`${base}/plan-studio/${result.data.id}`);
    },
  );
  return (
    <>
      <PageHeading
        title="AI Plan Studio"
        description="Turn a brief into a project proposal. Review every task before anything is created."
      />
      <div className="aw-studio-layout">
        <div className="aw-stack">
          <Panel title="Project brief">
            <form
              className="aw-form"
              onSubmit={(event) => {
                event.preventDefault();
                void generate.run();
              }}
            >
              <Field
                label="What should this project deliver?"
                hint="Describe the outcome, deliverables and constraints. Proposals create a new project only after approval."
              >
                {(id, description) => (
                  <textarea
                    id={id}
                    aria-describedby={description}
                    className="aw-textarea aw-brief"
                    value={brief}
                    onChange={(event) => setBrief(event.target.value)}
                    maxLength={5000}
                    required
                  />
                )}
              </Field>
              <p className="aw-muted">
                {brief.length.toLocaleString()} / 5,000 characters
              </p>
              <ErrorNotice error={generate.error} />
              {Boolean(generate.error) && (
                <p className="aw-muted">
                  Your brief is retained. Check proposal history before
                  generating again after an interrupted request.
                </p>
              )}
              <Button
                type="submit"
                pending={generate.pending}
                disabled={!brief.trim()}
              >
                <SparkleIcon size={18} aria-hidden="true" />
                {generate.pending ? "Generating proposal" : "Generate proposal"}
              </Button>
            </form>
          </Panel>
        </div>
        <div>
          <Panel
            title="Proposal history"
            className="aw-panel-flush"
            action={
              <Button
                variant="ghost"
                onClick={() => {
                  void proposals.refetch();
                }}
              >
                Refresh history
              </Button>
            }
          >
            <div className="aw-toolbar">
              <Field label="Proposal status">
                {(id) => (
                  <select
                    id={id}
                    className="aw-select"
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                  >
                    <option value="">All statuses</option>
                    {["pending", "approved", "rejected", "failed"].map(
                      (value) => (
                        <option key={value} value={value}>
                          {label(value)}
                        </option>
                      ),
                    )}
                  </select>
                )}
              </Field>
            </div>
            {proposals.isPending ? (
              <div className="aw-panel-body">
                <Loading label="Loading proposal history" />
              </div>
            ) : proposals.isError ? (
              <div className="aw-panel-body">
                <ErrorNotice
                  error={proposals.error}
                  retry={() => {
                    void proposals.refetch();
                  }}
                />
              </div>
            ) : !proposals.items.length ? (
              <EmptyState
                title={
                  status ? "No proposals with this status" : "No proposals yet"
                }
                description="Generate a proposal from a clear project brief."
              />
            ) : (
              <ul className="aw-history-list">
                {proposals.items.map((item) => (
                  <li key={item.id}>
                    <Link href={`${base}/plan-studio/${item.id}`}>
                      <strong>Proposal {shortId(item.id)}</strong>
                      <div className="aw-list-row">
                        <Badge value={item.status} />
                        <time dateTime={item.createdAt}>
                          {dateTime(item.createdAt)}
                        </time>
                      </div>
                      <span>
                        {item.taskCount} tasks · {item.dependencyCount}{" "}
                        dependencies
                      </span>
                      <span className="aw-muted">
                        {item.provider === "mock"
                          ? "Mock provider"
                          : `Gemini · ${item.model}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <LoadMore
              count={proposals.items.length}
              noun="proposals"
              hasNextPage={proposals.hasNextPage}
              pending={proposals.isFetchingNextPage}
              onLoad={() => {
                void proposals.fetchNextPage();
              }}
              error={proposals.pageError}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}

function ProposalReview({ proposalId }: { proposalId: string }) {
  const { workspace, base } = useWorkspace();
  const notify = useNotice();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [receipt, setReceipt] = useState<Schema<"Approval"> | null>(null);
  const query = useQuery({
    queryKey: ["workspace", workspace.id, "proposal", proposalId],
    queryFn: ({ signal }) => api.proposal(workspace.id, proposalId, signal),
  });
  const approve = useAction(
    () => api.approve(workspace.id, proposalId),
    (result) => {
      setReceipt(result.data);
      setDecision(null);
      void invalidate();
      notify(
        result.data.alreadyApplied
          ? "Plan was already applied; existing resources verified"
          : "Plan approved and project created",
      );
    },
  );
  const reject = useAction(
    () => api.reject(workspace.id, proposalId),
    (result) => {
      setDecision(null);
      void invalidate();
      notify(
        result.data.alreadyRejected
          ? "Proposal was already rejected"
          : "Proposal rejected",
      );
    },
  );
  if (query.isPending) return <Loading label="Loading proposal" />;
  if (query.isError || !query.data)
    return (
      <ErrorNotice
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      />
    );
  const proposal = query.data.data;
  const plan = proposal.proposedPlan;
  const resources = receipt?.resources ?? proposal.createdResourceMap;
  return (
    <div className="aw-stack">
      <Panel title="Review proposal" action={<Badge value={proposal.status} />}>
        <div className="aw-stack-sm">
          <div className="aw-inline-actions">
            <span>
              {proposal.provider === "mock"
                ? "Mock provider"
                : `Gemini · ${proposal.model}`}
            </span>
            <span className="aw-muted">
              Created {dateTime(proposal.createdAt)}
            </span>
          </div>
          <details className="aw-details">
            <summary>Original brief</summary>
            <p className="aw-preserve">{proposal.brief}</p>
          </details>
          {proposal.status === "failed" && (
            <div className="aw-info aw-warning">
              <p>
                This proposal could not be generated. No project was created.
              </p>
              {proposal.errorCode && <p>Reason: {label(proposal.errorCode)}</p>}
            </div>
          )}
          {plan && (
            <>
              <h2>{plan.project.name}</h2>
              {plan.project.description && (
                <p className="aw-prose aw-preserve">
                  {plan.project.description}
                </p>
              )}
              <div className="aw-inline-actions aw-muted">
                <span>{plan.tasks.length} tasks</span>
                <span>{plan.dependencies.length} dependencies</span>
                {plan.milestones && (
                  <span>{plan.milestones.length} milestones</span>
                )}
              </div>
            </>
          )}
          {proposal.status === "pending" && plan && (
            <div className="aw-decision-bar">
              <p>
                Review the plan below. Approval creates the project, tasks and
                dependencies together.
              </p>
              <div className="aw-inline-actions">
                <Button
                  variant="secondary"
                  onClick={() => setDecision("reject")}
                >
                  Reject proposal
                </Button>
                <Button onClick={() => setDecision("approve")}>
                  Approve plan
                </Button>
              </div>
            </div>
          )}
          {proposal.status === "rejected" && (
            <p className="aw-info">
              Rejected {dateTime(proposal.rejectedAt)}. No project was created
              from this proposal.
            </p>
          )}
          {resources && (
            <div className="aw-approval-receipt">
              <h3>
                {receipt?.alreadyApplied
                  ? "Already applied — resources verified"
                  : "Created resources"}
              </h3>
              <LinkButton
                variant="primary"
                href={`${base}/projects/${resources.projectId}`}
              >
                Open created project
              </LinkButton>
              <ul className="aw-evidence-links">
                {Object.entries(resources.taskIds).map(([tempId, id]) => (
                  <li key={tempId}>
                    <Link
                      className="aw-link"
                      href={`${base}/projects/${resources.projectId}/tasks?task=${id}`}
                    >
                      {plan?.tasks.find((task) => task.tempId === tempId)
                        ?.title ?? tempId}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="aw-muted">
                {resources.dependencyIds.length} dependencies created
              </p>
              {proposal.status === "approved" && (
                <Button
                  variant="ghost"
                  pending={approve.pending}
                  onClick={() => {
                    void approve.run();
                  }}
                >
                  Verify approval
                </Button>
              )}
              <ErrorNotice error={approve.error} />
            </div>
          )}
        </div>
      </Panel>
      {plan && <PlanContents plan={plan} />}
      <Modal
        open={decision !== null}
        onOpenChange={(open) => {
          if (!open && !approve.pending && !reject.pending) setDecision(null);
        }}
        title={
          decision === "approve"
            ? "Approve this plan?"
            : "Reject this proposal?"
        }
        description={
          decision === "approve"
            ? `Creates one project with ${plan?.tasks.length ?? 0} tasks and ${plan?.dependencies.length ?? 0} dependencies. This applies the reviewed proposal exactly as stored.`
            : "The proposal remains in history. No project or tasks will be created."
        }
      >
        <div className="aw-stack">
          <ErrorNotice
            error={decision === "approve" ? approve.error : reject.error}
          />
          <div className="aw-form-actions">
            <Button
              variant="secondary"
              disabled={approve.pending || reject.pending}
              onClick={() => setDecision(null)}
            >
              Cancel
            </Button>
            <Button
              variant={decision === "approve" ? "primary" : "danger"}
              pending={approve.pending || reject.pending}
              onClick={() => {
                if (decision === "approve") void approve.run();
                else void reject.run();
              }}
            >
              {decision === "approve"
                ? "Confirm approval"
                : "Confirm rejection"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function PlanContents({ plan }: { plan: Schema<"Plan"> }) {
  const name = (id: string) =>
    plan.tasks.find((task) => task.tempId === id)?.title ?? id;
  return (
    <>
      <Panel title="Proposed tasks" className="aw-panel-flush">
        <div className="aw-table-wrap">
          <table className="aw-table">
            <caption className="aw-visually-hidden">
              Read-only proposed tasks; approval applies this exact plan.
            </caption>
            <thead>
              <tr>
                <th scope="col">Task</th>
                <th scope="col">Priority</th>
                <th scope="col">Due</th>
              </tr>
            </thead>
            <tbody>
              {plan.tasks.map((task) => (
                <tr key={task.tempId}>
                  <td>
                    <strong>{task.title}</strong>
                    {task.description && (
                      <span className="aw-row-description aw-preserve">
                        {task.description}
                      </span>
                    )}
                  </td>
                  <td>
                    <Badge value={task.priority} />
                  </td>
                  <td>{dateTime(task.dueAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Proposed dependencies">
        {plan.dependencies.length ? (
          <ul className="aw-list">
            {plan.dependencies.map((edge) => (
              <li key={`${edge.prerequisiteTempId}:${edge.dependentTempId}`}>
                <div className="aw-dependency-path">
                  <span>{name(edge.prerequisiteTempId)}</span>
                  <span>must precede</span>
                  <span>{name(edge.dependentTempId)}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="aw-muted">No dependencies proposed.</p>
        )}
      </Panel>
      {!!plan.milestones?.length && (
        <Panel title="Milestones">
          <ul className="aw-evidence-links">
            {plan.milestones.map((milestone, index) => (
              <li key={index}>{milestone}</li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
