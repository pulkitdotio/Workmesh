"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import type { Schema } from "@/frontend/api/types";
import { dateTime, label, shortId, useAction } from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import {
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  LinkButton,
  Loading,
  Panel,
} from "./ui";
import { useProjectTasks } from "./work-management";

export function ProjectRisks({ projectId }: { projectId: string }) {
  const { workspace, base } = useWorkspace();
  const tasks = useProjectTasks(projectId);
  const risks = useQuery({
    queryKey: ["workspace", workspace.id, "risks", projectId],
    queryFn: ({ signal }) => api.risks(workspace.id, projectId, signal),
  });
  if (risks.isPending) return <Loading label="Computing project risks" />;
  if (risks.isError || !risks.data)
    return (
      <ErrorNotice
        error={risks.error}
        retry={() => {
          void risks.refetch();
        }}
      />
    );
  const value = risks.data.data;
  const root = `${base}/projects/${projectId}`;
  const name = (id: string) =>
    tasks.items.find((task) => task.id === id)?.title ?? `Task ${shortId(id)}`;
  const taskLink = (id: string) => (
    <Link className="aw-link" href={`${root}/risks?task=${id}`} scroll={false}>
      {name(id)}
    </Link>
  );
  return (
    <div className="aw-stack">
      <div className="aw-view-note">
        <p>
          Deterministic project evidence · Computed {dateTime(value.computedAt)}
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            void risks.refetch();
          }}
        >
          Refresh risks
        </Button>
      </div>
      <div className="aw-risk-summary">
        <span>
          <strong>{value.overdueTaskIds.length}</strong> overdue tasks
        </span>
        <span>
          <strong>{value.blockedTasks.length}</strong> tasks blocked by
          prerequisites
        </span>
        <span>
          <strong>{value.downstreamImpact.length}</strong> downstream impacts
        </span>
      </div>
      {!value.riskSources.length && !value.blockedTasks.length ? (
        <EmptyState
          title="No current risk sources"
          description="No incomplete overdue tasks or manual blockers were found in this project."
        />
      ) : (
        <div className="aw-equal-columns">
          <Panel title="Overdue and manual blockers">
            {value.riskSources.length ? (
              <ul className="aw-list">
                {value.riskSources.map((source) => (
                  <li key={source.taskId}>
                    <div className="aw-list-row">
                      {taskLink(source.taskId)}
                      <div className="aw-inline-actions">
                        {source.reasons.map((reason) => (
                          <Badge key={reason} value={reason} tone="amber" />
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="aw-muted">No overdue or manually blocked tasks.</p>
            )}
          </Panel>
          <Panel title="Incomplete prerequisites">
            {value.blockedTasks.length ? (
              <ul className="aw-list">
                {value.blockedTasks.map((blocked) => (
                  <li key={blocked.taskId}>
                    {taskLink(blocked.taskId)}
                    <p className="aw-muted aw-list-note">Waiting on:</p>
                    <ul className="aw-evidence-links">
                      {blocked.incompletePrerequisiteIds.map((id) => (
                        <li key={id}>{taskLink(id)}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="aw-muted">No tasks are blocked by prerequisites.</p>
            )}
          </Panel>
        </div>
      )}
      <Panel
        title="Downstream impact"
        description="Real directed paths from each risk source to affected work."
      >
        {!value.downstreamImpact.length ? (
          <p className="aw-muted">No downstream impacts found.</p>
        ) : (
          <ul className="aw-list">
            {value.downstreamImpact.map((impact) => (
              <li key={`${impact.sourceTaskId}:${impact.affectedTaskId}`}>
                <div className="aw-list-row">
                  <div>
                    <h3>
                      {name(impact.sourceTaskId)} affects{" "}
                      {name(impact.affectedTaskId)}
                    </h3>
                    <ol className="aw-path-list">
                      {impact.pathTaskIds.map((id) => (
                        <li key={id}>{taskLink(id)}</li>
                      ))}
                    </ol>
                  </div>
                  <LinkButton
                    href={`${root}/dependencies?path=${encodeURIComponent(impact.pathTaskIds.join(","))}`}
                    variant="secondary"
                  >
                    Trace path
                  </LinkButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <HealthSummary key={value.computedAt} projectId={projectId} />
    </div>
  );
}

function HealthSummary({ projectId }: { projectId: string }) {
  const { workspace, base } = useWorkspace();
  const [summary, setSummary] = useState<Schema<"HealthSummary"> | null>(null);
  const generate = useAction(
    () => api.summary(workspace.id, projectId),
    (result) => setSummary(result.data),
  );
  return (
    <Panel
      title="Project health explanation"
      description="Generate a grounded snapshot from current deterministic risk evidence."
      action={
        <Button
          variant="secondary"
          pending={generate.pending}
          onClick={() => {
            void generate.run();
          }}
        >
          {summary ? "Regenerate explanation" : "Generate explanation"}
        </Button>
      }
    >
      <ErrorNotice error={generate.error} />
      {generate.pending && (
        <p className="aw-muted" role="status">
          Checking current evidence and preparing the explanation…
        </p>
      )}
      {!summary && !generate.pending && !generate.error && (
        <p className="aw-muted">
          Run this explicitly when you need an explanation. No AI request runs
          on page load.
        </p>
      )}
      {summary && (
        <div className="aw-stack-sm">
          <div className="aw-inline-actions">
            <Badge value={summary.mode} />
            <span className="aw-muted">
              {summary.provider === "mock"
                ? "Mock provider"
                : summary.provider === "deterministic"
                  ? "Deterministic explanation"
                  : `Gemini · ${summary.model}`}
            </span>
            <time className="aw-muted" dateTime={summary.computedAt}>
              {dateTime(summary.computedAt)}
            </time>
          </div>
          <p className="aw-prose aw-preserve">{summary.summary}</p>
          {summary.fallbackCode && (
            <p className="aw-info aw-warning">
              Provider fallback: {label(summary.fallbackCode)}. This is the
              deterministic explanation.
            </p>
          )}
          {summary.contextTruncated && (
            <p className="aw-info">
              Evidence was bounded: {summary.facts.length} of{" "}
              {summary.totalFacts} facts included.
            </p>
          )}
          <ul className="aw-list">
            {summary.facts.map((fact) => (
              <li key={fact.id}>
                <p>{fact.text}</p>
                <div className="aw-inline-actions aw-list-note">
                  {fact.taskIds.map((id) => (
                    <Link
                      key={id}
                      className="aw-link"
                      href={`${base}/projects/${projectId}/risks?task=${id}`}
                      scroll={false}
                    >
                      Task {shortId(id)}
                    </Link>
                  ))}
                  {fact.pathTaskIds.length > 1 && (
                    <Link
                      className="aw-link"
                      href={`${base}/projects/${projectId}/dependencies?path=${encodeURIComponent(fact.pathTaskIds.join(","))}`}
                    >
                      Trace evidence path
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="aw-muted">
            Validated extractive evidence · Snapshot {summary.riskReference}
          </p>
        </div>
      )}
    </Panel>
  );
}
