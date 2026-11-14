import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppBrand, LinkButton } from "@/components/workspace/ui";
import { AuthArtwork } from "@/components/workspace/auth-artwork";
import "@/components/workspace/app.css";
import "@/components/workspace/auth.css";

export const metadata: Metadata = {
  title: "Account — AI Work OS",
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="aw-scope aw-auth-surface">
      <svg
        className="aw-auth-filters"
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter
            id="auth-glass-distortion"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.012"
              numOctaves="2"
              seed="92"
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="2" result="blurred" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="blurred"
              scale="85"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>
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
        <section className="aw-auth-glass" aria-label="Account access">
          <AuthArtwork />
          <div className="aw-auth-form-panel">{children}</div>
        </section>
      </main>
    </div>
  );
}
