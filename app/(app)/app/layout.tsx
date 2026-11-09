import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders, SessionGate } from "@/components/workspace/providers";
import "@/components/workspace/app.css";

export const metadata: Metadata = {
  title: { default: "Workspace — AI Work OS", template: "%s — AI Work OS" },
  description:
    "Projects, dependencies, reviewed AI plans and source-grounded team knowledge.",
  robots: { index: false, follow: false },
};

export default function ApplicationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="aw-scope aw-app">
      <AppProviders>
        <SessionGate>{children}</SessionGate>
      </AppProviders>
    </div>
  );
}
