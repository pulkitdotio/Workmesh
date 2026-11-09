"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
import { canAdmin, type Member, type Schema } from "@/frontend/api/types";
import {
  dateTime,
  label,
  shortId,
  useAction,
  useInvalidateWorkspace,
  useNow,
  usePaged,
} from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useIdentity, useNotice } from "./providers";
import {
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  LoadMore,
  Loading,
  Modal,
  PageHeading,
  Panel,
  TextField,
} from "./ui";
import { ConfirmDelete, memberName } from "./work-forms";

export function TeamScreen() {
  const { workspace } = useWorkspace();
  const identity = useIdentity();
  const members = usePaged<Member>(
    ["workspace", workspace.id, "members"],
    (cursor, signal) =>
      api.members(workspace.id, { cursor, limit: 50 }, signal),
  );
  return (
    <>
      <PageHeading
        title="Team"
        description="The people with access to this workspace."
        action={canAdmin(workspace.role) ? <CreateInvitation /> : undefined}
      />
      <div className="aw-stack">
        <Panel
          title="Members"
          className="aw-panel-flush"
          action={
            <Button
              variant="ghost"
              onClick={() => {
                void members.refetch();
              }}
            >
              Refresh members
            </Button>
          }
        >
          {members.isPending ? (
            <div className="aw-panel-body">
              <Loading label="Loading members" />
            </div>
          ) : members.isError ? (
            <div className="aw-panel-body">
              <ErrorNotice
                error={members.error}
                retry={() => {
                  void members.refetch();
                }}
              />
            </div>
          ) : !members.items.length ? (
            <EmptyState
              title="No members available"
              description="Refresh to check your current workspace access."
            />
          ) : (
            <>
              <div className="aw-table-wrap aw-desktop-table">
                <table className="aw-table">
                  <caption className="aw-visually-hidden">
                    Workspace members and current access
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Member</th>
                      <th scope="col">Role</th>
                      <th scope="col">Joined</th>
                      <th scope="col">Access</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.items.map((member) => (
                      <tr key={member.id} data-member-user={member.userId}>
                        <td>
                          <span className="aw-member-name">
                            {memberName(member)}
                            {member.userId === identity.user.id && (
                              <span className="aw-muted"> · You</span>
                            )}
                          </span>
                          <span className="aw-identifier">
                            <span className="aw-identifier-label">User ID</span>
                            <span translate="no">{member.userId}</span>
                          </span>
                        </td>
                        <td>
                          <Badge value={member.role} />
                        </td>
                        <td>{dateTime(member.createdAt)}</td>
                        <td>
                          {member.role === "owner" ? (
                            <span className="aw-muted">Owner is protected</span>
                          ) : canAdmin(workspace.role) ? (
                            <MemberActions
                              key={`${member.userId}:${member.role}`}
                              member={member}
                            />
                          ) : (
                            <span className="aw-muted">View only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="aw-mobile-list">
                {members.items.map((member) => (
                  <li key={member.id}>
                    <h3>
                      {memberName(member)}
                      {member.userId === identity.user.id ? " · You" : ""}
                    </h3>
                    <p className="aw-identifier">
                      <span className="aw-identifier-label">User ID</span>
                      <span translate="no">{member.userId}</span>
                    </p>
                    <div className="aw-mobile-meta">
                      <Badge value={member.role} />
                      <span>Joined {dateTime(member.createdAt)}</span>
                    </div>
                    {member.role === "owner" ? (
                      <p className="aw-muted aw-list-note">
                        Owner is protected
                      </p>
                    ) : (
                      canAdmin(workspace.role) && (
                        <div className="aw-list-note">
                          <MemberActions
                            key={`${member.userId}:${member.role}`}
                            member={member}
                          />
                        </div>
                      )
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          <LoadMore
            count={members.items.length}
            noun="members"
            hasNextPage={members.hasNextPage}
            pending={members.isFetchingNextPage}
            onLoad={() => {
              void members.fetchNextPage();
            }}
            error={members.pageError}
          />
        </Panel>
        {canAdmin(workspace.role) && <InvitationList />}
      </div>
    </>
  );
}

function MemberActions({ member }: { member: Member }) {
  const { workspace, refreshWorkspace } = useWorkspace();
  const identity = useIdentity();
  const cache = useQueryClient();
  const notify = useNotice();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<"admin" | "member" | "viewer">(
    member.role === "owner" ? "member" : member.role,
  );
  const change = useAction(
    () => api.updateMember(workspace.id, member.userId, { role }),
    () => {
      setOpen(false);
      void invalidate();
      refreshWorkspace();
      notify("Member role updated");
    },
  );
  return (
    <div className="aw-inline-actions">
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Change role
      </Button>
      <ConfirmDelete
        name={memberName(member)}
        title="Remove this member?"
        description="Removes their workspace access and unassigns their tasks. Their comments and audit history remain."
        buttonText="Remove member"
        action={() => api.removeMember(workspace.id, member.userId)}
        onDone={() => {
          void invalidate();
          void cache.invalidateQueries({ queryKey: ["workspaces"] });
          refreshWorkspace();
          notify("Member removed");
        }}
      />
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!change.pending) setOpen(value);
        }}
        title="Change member role"
        description={memberName(member)}
      >
        <form
          className="aw-form"
          onSubmit={(event) => {
            event.preventDefault();
            void change.run();
          }}
        >
          <Field label="New role">
            {(id) => (
              <select
                id={id}
                className="aw-select"
                value={role}
                onChange={(event) => setRole(event.target.value as typeof role)}
              >
                {["admin", "member", "viewer"].map((value) => (
                  <option key={value} value={value}>
                    {label(value)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {member.userId === identity.user.id && (
            <p className="aw-info aw-warning">
              Changing your own role may remove your management access.
            </p>
          )}
          <ErrorNotice error={change.error} />
          <div className="aw-form-actions">
            <Button
              variant="secondary"
              disabled={change.pending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              pending={change.pending}
              disabled={role === member.role}
            >
              Save role
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function CreateInvitation() {
  const { workspace } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<"admin" | "member" | "viewer">("member");
  const [hours, setHours] = useState(48);
  const [uses, setUses] = useState(1);
  const [issued, setIssued] = useState<Schema<"IssuedInvitation"> | null>(null);
  const [copyError, setCopyError] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  const invalidate = useInvalidateWorkspace(workspace.id);
  const create = useAction(
    () =>
      api.invite(workspace.id, { role, expiresInHours: hours, maxUses: uses }),
    (result) => {
      setIssued(result.data);
      void invalidate();
    },
  );
  function close() {
    setOpen(false);
    setIssued(null);
    setCopyError(null);
    setCopied(false);
    create.clearError();
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>Create invitation</Button>
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!value && !create.pending) close();
          else if (value) setOpen(true);
        }}
        title={issued ? "Save this invitation token" : "Create invitation"}
        description={
          issued
            ? "Shown once. Share it privately with the person joining your workspace."
            : "Recipients paste the token into Accept invitation on the workspace selection page."
        }
      >
        {issued ? (
          <div className="aw-stack">
            <TextField
              label="Invitation token"
              value={issued.token}
              readOnly
              autoComplete="off"
              spellCheck={false}
              onFocus={(event) => event.target.select()}
            />
            <p>
              {label(issued.role)} access · Expires {dateTime(issued.expiresAt)}{" "}
              · Up to {issued.maxUses} use{issued.maxUses === 1 ? "" : "s"}
            </p>
            <ErrorNotice error={copyError} compact />
            <div className="aw-inline-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  void Promise.resolve()
                    .then(() => {
                      if (!navigator.clipboard?.writeText)
                        throw new Error("Clipboard unavailable");
                      return navigator.clipboard.writeText(issued.token);
                    })
                    .then(() => {
                      setCopied(true);
                      setCopyError(null);
                    })
                    .catch(() =>
                      setCopyError(
                        new ClientError(
                          "CLIPBOARD_UNAVAILABLE",
                          "Clipboard access is unavailable. Select the token and copy it manually.",
                        ),
                      ),
                    );
                }}
              >
                {copied ? "Token copied" : "Copy token"}
              </Button>
              <Button onClick={close}>Done</Button>
            </div>
            <p className="aw-muted">
              Closing removes this token from the screen. You can revoke the
              invitation from the list.
            </p>
          </div>
        ) : (
          <form
            className="aw-form"
            onSubmit={(event) => {
              event.preventDefault();
              void create.run();
            }}
          >
            <Field label="Invitation role">
              {(id) => (
                <select
                  id={id}
                  className="aw-select"
                  value={role}
                  onChange={(event) =>
                    setRole(event.target.value as typeof role)
                  }
                >
                  {["admin", "member", "viewer"].map((value) => (
                    <option key={value} value={value}>
                      {label(value)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <div className="aw-form-row">
              <TextField
                label="Expires in hours"
                type="number"
                min={1}
                max={168}
                step={1}
                required
                value={hours}
                onChange={(event) => setHours(Number(event.target.value))}
              />
              <TextField
                label="Maximum uses"
                type="number"
                min={1}
                max={10}
                step={1}
                required
                value={uses}
                onChange={(event) => setUses(Number(event.target.value))}
              />
            </div>
            <ErrorNotice error={create.error} />
            <div className="aw-form-actions">
              <Button
                variant="secondary"
                disabled={create.pending}
                onClick={close}
              >
                Cancel
              </Button>
              <Button type="submit" pending={create.pending}>
                Create invitation
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

function InvitationList() {
  const { workspace } = useWorkspace();
  const now = useNow();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notify = useNotice();
  const invitations = usePaged<Schema<"Invitation">>(
    ["workspace", workspace.id, "invitations"],
    (cursor, signal) =>
      api.invitations(workspace.id, { cursor, limit: 20 }, signal),
  );
  return (
    <Panel
      title="Invitations"
      description="Only invitation metadata is retained here. Tokens cannot be retrieved again."
      action={
        <Button
          variant="ghost"
          onClick={() => {
            void invitations.refetch();
          }}
        >
          Refresh invitations
        </Button>
      }
    >
      {invitations.isPending ? (
        <Loading label="Loading invitations" />
      ) : invitations.isError ? (
        <ErrorNotice
          error={invitations.error}
          retry={() => {
            void invitations.refetch();
          }}
        />
      ) : !invitations.items.length ? (
        <p className="aw-muted">No invitations have been created.</p>
      ) : (
        <ul className="aw-list">
          {invitations.items.map((item) => {
            const status = item.revokedAt
              ? "revoked"
              : Date.parse(item.expiresAt) <= now
                ? "expired"
                : item.usesCount >= item.maxUses
                  ? "exhausted"
                  : "active";
            return (
              <li key={item.id} data-invitation={item.id}>
                <div className="aw-list-row">
                  <div>
                    <h3>Invitation {shortId(item.id)}</h3>
                    <div className="aw-mobile-meta">
                      <Badge
                        value={status}
                        tone={status === "active" ? "green" : "neutral"}
                      />
                      <Badge value={item.role} />
                      <span>
                        {item.usesCount} / {item.maxUses} uses
                      </span>
                    </div>
                    <p>Expires {dateTime(item.expiresAt)}</p>
                  </div>
                  {status === "active" && (
                    <ConfirmDelete
                      name="revoke"
                      title="Revoke this invitation?"
                      description="This token will no longer allow anyone to join the workspace."
                      buttonText="Revoke invitation"
                      action={() => api.revokeInvitation(workspace.id, item.id)}
                      onDone={() => {
                        void invalidate();
                        notify("Invitation revoked");
                      }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <LoadMore
        count={invitations.items.length}
        noun="invitations"
        hasNextPage={invitations.hasNextPage}
        pending={invitations.isFetchingNextPage}
        onLoad={() => {
          void invitations.fetchNextPage();
        }}
        error={invitations.pageError}
      />
    </Panel>
  );
}
