"use client";

import Link from "next/link";
import { Dialog } from "radix-ui";
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CircleNotchIcon,
  FolderOpenIcon,
  LockKeyIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Brand } from "@/components/landing/shared";
import { ClientError, errorMessage } from "@/frontend/api/errors";
import { label } from "@/frontend/hooks";

export function AppBrand({ href = "/app" }: { href?: string }) {
  return (
    <Link href={href} className="aw-brand" aria-label="AI Work OS home">
      <Brand inverse />
    </Link>
  );
}

export function Button({
  children,
  className = "",
  variant = "primary",
  pending = false,
  type = "button",
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  pending?: boolean;
}) {
  return (
    <button
      type={type}
      className={`aw-button aw-button-${variant} ${className}`}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending && (
        <CircleNotchIcon size={18} className="aw-spin" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  variant = "secondary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
}) {
  return (
    <Link className={`aw-button aw-button-${variant} ${className}`} href={href}>
      {children}
    </Link>
  );
}

export function IconButton({
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`aw-icon-button ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label: text,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string, descriptionId: string | undefined) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const description = hint || error ? `${id}-description` : undefined;
  return (
    <div className={`aw-field ${className}`}>
      <label htmlFor={id}>{text}</label>
      {children(id, description)}
      {(hint || error) && (
        <p
          id={description}
          className={error ? "aw-field-error" : "aw-field-hint"}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, description) => (
        <input
          {...props}
          id={id}
          aria-invalid={!!error || undefined}
          aria-describedby={description}
          className={`aw-input ${props.className ?? ""}`}
        />
      )}
    </Field>
  );
}

export function PageHeading({
  title,
  description,
  action,
  compactMobile = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  compactMobile?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const titleId = useId();
  const compact = compactMobile && title.length > 70;
  return (
    <div className="aw-page-heading">
      <div>
        <h1
          id={titleId}
          className={
            compact
              ? `aw-mobile-title ${expanded ? "aw-title-expanded" : ""}`
              : undefined
          }
        >
          {title}
        </h1>
        {compact && (
          <Button
            variant="ghost"
            className="aw-title-toggle"
            aria-expanded={expanded}
            aria-controls={titleId}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Show less" : "Show full name"}
          </Button>
        )}
        {description && <p>{description}</p>}
      </div>
      {action && <div className="aw-page-actions">{action}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`aw-panel ${className}`}>
      {(title || action) && (
        <div className="aw-panel-heading">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="aw-panel-body">{children}</div>
    </section>
  );
}

export function Badge({
  value,
  tone,
}: {
  value: string;
  tone?: "neutral" | "blue" | "amber" | "green" | "red";
}) {
  const state =
    tone ??
    (
      {
        in_progress: "blue",
        active: "blue",
        blocked: "amber",
        high: "amber",
        urgent: "red",
        done: "green",
        completed: "green",
        indexed: "green",
        approved: "green",
        failed: "red",
        pending: "amber",
        indexing: "blue",
        rejected: "neutral",
      } as Record<string, string>
    )[value] ??
    "neutral";
  return <span className={`aw-badge aw-badge-${state}`}>{label(value)}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="aw-empty">
      <FolderOpenIcon size={30} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Loading({
  label: text = "Loading workspace",
}: {
  label?: string;
}) {
  return (
    <div className="aw-loading" role="status">
      <span className="aw-visually-hidden">{text}</span>
      <div className="aw-skeleton aw-skeleton-title" aria-hidden="true" />
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className="aw-skeleton aw-skeleton-row"
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function ErrorNotice({
  error,
  retry,
  compact = false,
}: {
  error: unknown;
  retry?: () => void;
  compact?: boolean;
}) {
  if (!error) return null;
  const code = error instanceof ClientError ? error.code : null;
  const recovery: Record<string, string> = {
    DEPENDENCY_CYCLE:
      "Choose a different prerequisite or dependent task; the directed path must remain acyclic.",
    PREREQUISITE_INCOMPLETE:
      "Complete the prerequisite tasks before completing this task.",
    DEPENDENT_COMPLETED:
      "Reopen completed dependents before reopening their prerequisite.",
    INVALID_ASSIGNEE:
      "Refresh the member list and choose a current workspace member.",
    AI_EVIDENCE_SUPERSEDED:
      "The source changed. Run the search or question again for current evidence.",
    INDEX_SUPERSEDED:
      "The document changed during indexing. Review its current version and reindex deliberately.",
    NOT_FOUND:
      "This item may have been removed, or your workspace access may have changed.",
    FORBIDDEN:
      "Your current role cannot perform this action. Refresh the workspace to check your access.",
  };
  return (
    <div
      className={`aw-error ${compact ? "aw-error-compact" : ""}`}
      role="alert"
    >
      <WarningCircleIcon size={20} aria-hidden="true" />
      <div>
        <p>{errorMessage(error)}</p>
        {code && recovery[code] && <p>{recovery[code]}</p>}
        {error instanceof ClientError && error.requestId && (
          <details>
            <summary>Request details</summary>
            <p>
              {error.code} · {error.requestId}
            </p>
          </details>
        )}
        {retry && (
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}

export function PermissionState({
  title = "This action needs a different role",
  description = "An owner or admin can manage this area.",
  href,
}: {
  title?: string;
  description?: string;
  href: string;
}) {
  return (
    <div className="aw-permission">
      <LockKeyIcon size={32} aria-hidden="true" />
      <h1>{title}</h1>
      <p>{description}</p>
      <LinkButton href={href}>
        <ArrowLeftIcon size={18} aria-hidden="true" />
        Back to workspace
      </LinkButton>
    </div>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  drawer = false,
  side = "right",
  onCloseFocus,
  className = "",
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  drawer?: boolean;
  side?: "left" | "right";
  onCloseFocus?: () => void;
  className?: string;
}) {
  const previousFocus = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <div className="aw-scope">
          <Dialog.Overlay className="aw-overlay" />
          <Dialog.Content
            onOpenAutoFocus={() => {
              previousFocus.current =
                document.activeElement instanceof HTMLElement
                  ? document.activeElement
                  : null;
            }}
            onCloseAutoFocus={(event) => {
              if (onCloseFocus) {
                event.preventDefault();
                onCloseFocus();
              } else if (previousFocus.current?.isConnected) {
                event.preventDefault();
                previousFocus.current.focus();
              } else if (document.getElementById("workspace-main")) {
                event.preventDefault();
                document.getElementById("workspace-main")?.focus();
              }
            }}
            className={`aw-dialog ${drawer ? "aw-drawer" : ""} ${drawer && side === "left" ? "aw-drawer-left" : ""} ${className}`}
          >
            <div className="aw-dialog-heading">
              <div>
                <Dialog.Title>{title}</Dialog.Title>
                <Dialog.Description>{description}</Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <IconButton aria-label="Close dialog">
                  <XIcon size={20} aria-hidden="true" />
                </IconButton>
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function LoadMore({
  count,
  hasNextPage,
  pending,
  onLoad,
  noun = "items",
  error,
}: {
  count: number;
  hasNextPage?: boolean;
  pending: boolean;
  onLoad: () => void;
  noun?: string;
  error?: unknown;
}) {
  return (
    <div className="aw-pagination">
      <p>
        {count}{" "}
        {count === 1 ? noun.replace(/ies$/, "y").replace(/s$/, "") : noun}{" "}
        loaded{!hasNextPage ? " · End of list" : ""}
      </p>
      {hasNextPage && (
        <Button variant="secondary" pending={pending} onClick={onLoad}>
          Load more
          <ArrowRightIcon size={16} aria-hidden="true" />
        </Button>
      )}
      {Boolean(error) && <ErrorNotice error={error} compact />}
    </div>
  );
}

export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="aw-back-link">
      <ArrowLeftIcon size={17} aria-hidden="true" />
      {children}
    </Link>
  );
}
