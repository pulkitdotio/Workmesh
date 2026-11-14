import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppBrand, LinkButton } from "@/components/workspace/ui";
import "@/components/workspace/app.css";
import "@/components/workspace/auth.css";

export const metadata: Metadata = {
  title: "Account — AI Work OS",
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="aw-scope aw-auth-surface">
      <div className="aw-auth-landscape" aria-hidden="true" />
      <a className="aw-skip" href="#auth-main">
        Skip to authentication
      </a>
      <header className="aw-auth-header">
        <AppBrand href="/" />
        <LinkButton href="/" variant="ghost">
          Back to home
        </LinkButton>
      </header>
      <main id="auth-main" className="aw-auth-main" tabIndex={-1}>
        <section className="aw-auth-frame" aria-label="Account access">
          {children}
        </section>
      </main>
    </div>
  );
}
