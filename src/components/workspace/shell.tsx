"use client";

import Link from "next/link";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  CaretDownIcon,
  CaretUpDownIcon,
  CheckIcon,
  FolderIcon,
  HouseIcon,
  ListIcon,
  SidebarSimpleIcon,
  SignOutIcon,
  SquaresFourIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import type { Workspace } from "@/frontend/api/types";
import { label, useAction, usePaged } from "@/frontend/hooks";
import { useIdentity } from "./providers";
import {
  AppBrand,
  ErrorNotice,
  IconButton,
  LinkButton,
  Loading,
  Modal,
} from "./ui";

type WorkspaceContextValue = {
  workspace: Workspace;
  base: string;
  refreshWorkspace: () => void;
};
const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("Workspace context is missing.");
  return context;
}

export function WorkspaceBoundary({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const { user } = useIdentity();
  return (
    <WorkspaceShell key={`${user.id}:${workspaceId}`} workspaceId={workspaceId}>
      {children}
    </WorkspaceShell>
  );
}

function WorkspaceShell({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const identity = useIdentity();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobilePath, setMobilePath] = useState<string | null>(null);
  const mobileToggle = useRef<HTMLButtonElement | null>(null);
  const query = useQuery({
    queryKey: ["workspace", workspaceId, "identity"],
    queryFn: ({ signal }) => api.workspace(workspaceId, signal),
    staleTime: 0,
  });
  const choices = usePaged<Workspace>(
    ["workspaces", identity.user.id],
    (cursor, signal) => api.workspaces({ cursor, limit: 20 }, signal),
  );
  const logout = useAction(identity.signOut);
  useEffect(() => {
    const close = () => setMobilePath(null);
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);
  if (query.isPending)
    return (
      <main className="aw-gate">
        <Loading label="Checking workspace access" />
      </main>
    );
  if (query.isError || !query.data)
    return (
      <main className="aw-gate aw-stack">
        <AppBrand />
        <h1>This workspace is unavailable</h1>
        <ErrorNotice
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
        <LinkButton href="/app">
          <ArrowLeftIcon size={18} aria-hidden="true" />
          Choose another workspace
        </LinkButton>
      </main>
    );
  const workspace = query.data.data;
  const base = `/app/w/${workspaceId}`;
  const selected =
    pathname.slice(base.length).split("/").filter(Boolean)[0] ?? "overview";
  const navigation = [
    { name: "Overview", path: "", icon: HouseIcon },
    { name: "Projects", path: "/projects", icon: FolderIcon },
  ];
  const workspaceChoices = [
    workspace,
    ...choices.items.filter((item) => item.id !== workspace.id),
  ];
  function switcher() {
    return (
      <div className="aw-workspace-field">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="aw-workspace-trigger">
              <span className="aw-visually-hidden">Switch workspace, </span>
              <span className="aw-workspace-symbol">
                <SquaresFourIcon size={20} aria-hidden="true" />
              </span>
              <span className="aw-workspace-title">
                <strong>{workspace.name}</strong>
                <span>{label(workspace.role)}</span>
              </span>
              <CaretUpDownIcon size={16} aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <div className="aw-scope">
              <DropdownMenu.Content
                className="aw-menu"
                sideOffset={6}
                align="start"
              >
                <DropdownMenu.Label className="aw-menu-label">
                  Workspaces
                </DropdownMenu.Label>
                {workspaceChoices.map((choice) => (
                  <DropdownMenu.Item
                    key={choice.id}
                    className="aw-menu-item"
                    onSelect={() => {
                      setMobilePath(null);
                      router.push(`/app/w/${choice.id}`);
                    }}
                  >
                    <SquaresFourIcon size={18} aria-hidden="true" />
                    <span className="aw-menu-workspace-name">
                      {choice.name}
                    </span>
                    {choice.id === workspaceId && (
                      <CheckIcon size={16} aria-label="Current workspace" />
                    )}
                  </DropdownMenu.Item>
                ))}
                {choices.isError && (
                  <div className="aw-menu-label">
                    Workspace list unavailable. Open all workspaces to retry.
                  </div>
                )}
                <DropdownMenu.Separator className="aw-menu-separator" />
                <DropdownMenu.Item asChild>
                  <Link
                    className="aw-menu-item"
                    href="/app"
                    onClick={() => setMobilePath(null)}
                  >
                    <SquaresFourIcon size={18} aria-hidden="true" />
                    View all workspaces
                  </Link>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </div>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    );
  }
  function links() {
    return (
      <nav aria-label="Workspace navigation" className="aw-nav">
        <span className="aw-nav-group">Workspace</span>
        {navigation.map((item) => {
          const Icon = item.icon;
          const current = item.path
            ? pathname.startsWith(`${base}${item.path}`)
            : pathname === base;
          return (
            <Link
              key={item.name}
              href={`${base}${item.path}`}
              aria-current={current ? "page" : undefined}
              title={collapsed ? item.name : undefined}
              onClick={() => setMobilePath(null)}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="aw-nav-label">{item.name}</span>
            </Link>
          );
        })}
      </nav>
    );
  }
  function account(compact = false) {
    const name =
      identity.user.profile.displayName ||
      identity.email?.split("@")[0] ||
      "Your account";
    return (
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className={
              compact
                ? "aw-icon-button aw-account-trigger"
                : "aw-sidebar-account"
            }
          >
            <span className="aw-visually-hidden">Open account menu </span>
            <span className="aw-avatar" aria-hidden="true">
              {name.slice(0, 1).toUpperCase()}
            </span>
            {!compact && (
              <span className="aw-account-copy">
                <strong>{name}</strong>
                <span>{identity.email || "Account"}</span>
              </span>
            )}
            <CaretUpDownIcon size={16} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <div className="aw-scope">
            <DropdownMenu.Content
              className="aw-menu"
              align="end"
              sideOffset={8}
            >
              <DropdownMenu.Label className="aw-menu-label">
                {identity.email || name}
              </DropdownMenu.Label>
              <DropdownMenu.Item asChild>
                <Link
                  className="aw-menu-item"
                  href={`${base}/account`}
                  onClick={() => setMobilePath(null)}
                >
                  <UserCircleIcon size={18} aria-hidden="true" />
                  Account
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <Link className="aw-menu-item" href="/app">
                  <SquaresFourIcon size={18} aria-hidden="true" />
                  All workspaces
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="aw-menu-separator" />
              <DropdownMenu.Item
                className="aw-menu-item"
                disabled={logout.pending}
                onSelect={() => {
                  void logout.run();
                }}
              >
                <SignOutIcon size={18} aria-hidden="true" />
                {logout.pending ? "Signing out" : "Sign out"}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </div>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    );
  }
  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        base,
        refreshWorkspace: () => {
          void query.refetch();
          void identity.refresh();
        },
      }}
    >
      <div className="aw-app-shell" data-collapsed={collapsed}>
        <a className="aw-skip" href="#workspace-main">
          Skip to workspace
        </a>
        <aside className="aw-sidebar" id="workspace-sidebar">
          <AppBrand />
          {switcher()}
          <div className="aw-workspace-compact">
            <LinkButton href="/app" className="aw-icon-button" variant="ghost">
              <SquaresFourIcon size={20} aria-hidden="true" />
              <span className="aw-visually-hidden">Choose workspace</span>
            </LinkButton>
          </div>
          {links()}
          <div className="aw-sidebar-footer">{account()}</div>
        </aside>
        <div className="aw-content-shell">
          <header className="aw-header">
            <div className="aw-header-start">
              <IconButton
                className="aw-desktop-toggle"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!collapsed}
                aria-controls="workspace-sidebar"
                onClick={() => setCollapsed(!collapsed)}
              >
                <SidebarSimpleIcon size={21} aria-hidden="true" />
              </IconButton>
              <button
                className="aw-icon-button aw-mobile-toggle"
                ref={mobileToggle}
                type="button"
                aria-label="Open navigation"
                aria-haspopup="dialog"
                aria-expanded={mobilePath === pathname}
                onClick={() => setMobilePath(pathname)}
              >
                <ListIcon size={22} aria-hidden="true" />
              </button>
              <nav className="aw-breadcrumb" aria-label="Breadcrumb">
                <Link href={base}>{workspace.name}</Link>
                <span aria-hidden="true">/</span>
                <span>{label(selected)}</span>
              </nav>
            </div>
            <div className="aw-header-end aw-mobile-account">
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <IconButton
                    className="aw-account-trigger"
                    aria-label="Open account menu"
                  >
                    <span className="aw-avatar" aria-hidden="true">
                      {(
                        identity.user.profile.displayName ||
                        identity.email ||
                        "A"
                      )
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                    <CaretDownIcon size={12} aria-hidden="true" />
                  </IconButton>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <div className="aw-scope">
                    <DropdownMenu.Content
                      className="aw-menu"
                      align="end"
                      sideOffset={8}
                    >
                      <DropdownMenu.Label className="aw-menu-label">
                        {identity.email ||
                          identity.user.profile.displayName ||
                          "Your account"}
                      </DropdownMenu.Label>
                      <DropdownMenu.Item asChild>
                        <Link className="aw-menu-item" href={`${base}/account`}>
                          <UserCircleIcon size={18} aria-hidden="true" />
                          Account
                        </Link>
                      </DropdownMenu.Item>
                      <DropdownMenu.Item asChild>
                        <Link className="aw-menu-item" href="/app">
                          <SquaresFourIcon size={18} aria-hidden="true" />
                          All workspaces
                        </Link>
                      </DropdownMenu.Item>
                      <DropdownMenu.Separator className="aw-menu-separator" />
                      <DropdownMenu.Item
                        className="aw-menu-item"
                        disabled={logout.pending}
                        onSelect={() => {
                          void logout.run();
                        }}
                      >
                        <SignOutIcon size={18} aria-hidden="true" />
                        {logout.pending ? "Signing out" : "Sign out"}
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </div>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </header>
          {Boolean(logout.error) && (
            <div className="aw-content">
              <ErrorNotice error={logout.error} compact />
            </div>
          )}
          <main id="workspace-main" className="aw-content" tabIndex={-1}>
            {children}
          </main>
        </div>
        <Modal
          open={mobilePath === pathname}
          onOpenChange={(open) => setMobilePath(open ? pathname : null)}
          drawer
          side="left"
          className="aw-navigation-dialog"
          title="Navigation"
          description={workspace.name}
          onCloseFocus={() => {
            if (mobileToggle.current?.isConnected) mobileToggle.current.focus();
          }}
        >
          <div className="aw-mobile-nav">
            {switcher()}
            {links()}
            <div className="aw-mobile-account-footer">{account()}</div>
          </div>
        </Modal>
      </div>
    </WorkspaceContext.Provider>
  );
}
