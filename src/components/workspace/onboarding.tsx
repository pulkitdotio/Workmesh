"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRightIcon, PlusIcon, SignOutIcon } from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import type { Workspace } from "@/frontend/api/types";
import { useAction, usePaged } from "@/frontend/hooks";
import { identityInitial } from "@/frontend/identity-label";
import { useIdentity, useNotice } from "./providers";
import {
  AppBrand,
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  LoadMore,
  Loading,
  Modal,
  PageHeading,
  Panel,
  TextField,
} from "./ui";

export function WorkspacePicker() {
  const identity = useIdentity();
  const cache = useQueryClient();
  const router = useRouter();
  const notice = useNotice();
  const workspaces = usePaged<Workspace>(
    ["workspaces", identity.user.id],
    (cursor, signal) => api.workspaces({ cursor, limit: 20 }, signal),
  );
  const [name, setName] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [token, setToken] = useState("");
  const create = useAction(
    () => api.createWorkspace({ name: name.trim() }),
    (result) => {
      setName("");
      void cache.invalidateQueries({ queryKey: ["workspaces"] });
      void identity.refresh();
      notice("Workspace created.");
      router.push(`/app/w/${result.data.id}`);
    },
  );
  const accept = useAction(
    () => api.acceptInvitation({ token: token.trim() }),
    (result) => {
      setToken("");
      setInviteOpen(false);
      void cache.invalidateQueries({ queryKey: ["workspaces"] });
      void identity.refresh();
      notice("Invitation accepted.");
      router.push(`/app/w/${result.data.workspaceId}`);
    },
  );
  const logout = useAction(identity.signOut);
  return (
    <>
      <header className="aw-onboarding-header">
        <AppBrand />
        <Button
          variant="ghost"
          pending={logout.pending}
          onClick={() => {
            void logout.run();
          }}
        >
          <SignOutIcon size={18} aria-hidden="true" />
          Sign out
        </Button>
      </header>
      <main id="workspace-main" className="aw-onboarding" tabIndex={-1}>
        <PageHeading
          title="Choose your workspace"
          description="Open your team’s work, create a workspace, or accept an invitation."
        />
        {Boolean(logout.error) && <ErrorNotice error={logout.error} />}
        <div className="aw-equal-columns">
          <Panel
            title="Your workspaces"
            description="Your access is checked when a workspace opens."
          >
            {workspaces.isPending ? (
              <Loading label="Loading workspaces" />
            ) : workspaces.isError ? (
              <ErrorNotice
                error={workspaces.error}
                retry={() => {
                  void workspaces.refetch();
                }}
              />
            ) : workspaces.items.length ? (
              <>
                <div>
                  {workspaces.items.map((workspace) => (
                    <div className="aw-workspace-choice" key={workspace.id}>
                      <span className="aw-workspace-initial" aria-hidden="true">
                        {identityInitial(workspace.name)}
                      </span>
                      <Link href={`/app/w/${workspace.id}`}>
                        {workspace.name}
                      </Link>
                      <Badge value={workspace.role} />
                      <ArrowRightIcon size={18} aria-hidden="true" />
                    </div>
                  ))}
                </div>
                <LoadMore
                  count={workspaces.items.length}
                  noun="workspaces"
                  hasNextPage={workspaces.hasNextPage}
                  pending={workspaces.isFetchingNextPage}
                  onLoad={() => {
                    void workspaces.fetchNextPage();
                  }}
                  error={workspaces.pageError}
                />
              </>
            ) : (
              <EmptyState
                title="Your first workspace"
                description="Create a workspace for your project, or join a team with an invitation token."
              />
            )}
            <div className="aw-inline-actions" style={{ marginTop: 20 }}>
              <Button variant="secondary" onClick={() => setInviteOpen(true)}>
                Accept invitation
              </Button>
            </div>
          </Panel>
          <Panel
            title="Create a workspace"
            description="You’ll become its owner and can invite your team."
          >
            <form
              className="aw-form"
              onSubmit={(event) => {
                event.preventDefault();
                void create.run();
              }}
            >
              <TextField
                label="Workspace name"
                name="workspaceName"
                required
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="organization"
              />
              <ErrorNotice error={create.error} compact />
              <Button type="submit" pending={create.pending}>
                <PlusIcon size={18} aria-hidden="true" />
                Create workspace
              </Button>
            </form>
          </Panel>
        </div>
        <Modal
          open={inviteOpen}
          onOpenChange={(open) => {
            setInviteOpen(open);
            if (!open) setToken("");
          }}
          title="Accept an invitation"
          description="Paste the opaque invitation token shared by a workspace owner or admin."
        >
          <form
            className="aw-form"
            onSubmit={(event) => {
              event.preventDefault();
              void accept.run();
            }}
          >
            <TextField
              label="Invitation token"
              type="password"
              name="invitationToken"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              required
              minLength={43}
              maxLength={43}
              pattern="[A-Za-z0-9_-]{43}"
              hint="Tokens expire and may be single-use. They are never included in a URL."
            />
            <ErrorNotice error={accept.error} compact />
            <div className="aw-form-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setInviteOpen(false);
                  setToken("");
                }}
              >
                Cancel
              </Button>
              <Button type="submit" pending={accept.pending}>
                Join workspace
              </Button>
            </div>
          </form>
        </Modal>
      </main>
    </>
  );
}
