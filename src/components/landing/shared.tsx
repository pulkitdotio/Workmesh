import type { ReactNode } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react/ssr";

export const repositoryUrl = "https://github.com/pulkitdotio/AI-Work-OS";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={`brand${inverse ? " brand-inverse" : ""}`}>
      {/* Original interlocking work-block mark; not the reference's mountain logo. */}
      <svg
        className="brand-mark"
        width="26"
        height="26"
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <path d="M3 4h9v8H3zM14 14h9v8h-9z" fill="currentColor" />
        <path
          d="M16 4h7v6M3 16v6h7M7 8l12 10"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      AI Work OS
    </span>
  );
}

export function ActionLink({
  href,
  children,
  secondary = false,
  external = false,
}: {
  href: string;
  children: ReactNode;
  secondary?: boolean;
  external?: boolean;
}) {
  return (
    <a
      className={`button${secondary ? " button-secondary" : ""}`}
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
      <ArrowRightIcon size={19} weight="regular" aria-hidden="true" />
      {external && <span className="sr-only"> (opens in a new tab)</span>}
    </a>
  );
}
