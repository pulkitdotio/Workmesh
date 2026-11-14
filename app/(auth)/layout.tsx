import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppBrand, LinkButton } from "@/components/workspace/ui";
import "@/components/workspace/app.css";

export const metadata: Metadata = {
  title: "Account — AI Work OS",
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="aw-scope aw-auth-surface">
      <header className="aw-auth-header">
        <AppBrand href="/" />
        <LinkButton href="/" variant="ghost">
          Back to home
        </LinkButton>
      </header>
      <main className="aw-auth-main">{children}</main>
    </div>
  );
}
