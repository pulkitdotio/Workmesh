import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: "../public/fonts/InterVariable-latin.woff2",
  display: "swap",
  variable: "--font-inter",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "AI Work OS — Turn ideas into execution with AI",
  description:
    "Plan work, uncover dependency risks, and find source-cited answers in one team workspace. AI proposes. Your team decides.",
  openGraph: {
    title: "AI Work OS — Turn ideas into execution with AI",
    description:
      "Plan work, uncover risks, and find answers in one workspace. AI planning with human approval, dependencies, and cited knowledge.",
    type: "website",
    locale: "en_US",
    siteName: "AI Work OS",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.variable}>{children}</body>
    </html>
  );
}
