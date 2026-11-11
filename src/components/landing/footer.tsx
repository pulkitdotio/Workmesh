import Link from "next/link";
import { ArrowRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
import { Brand, repositoryUrl } from "./shared";

export function ClosingCTA() {
  return (
    <section className="closing-invitation" aria-labelledby="closing-heading">
      <div className="landing-container closing-layout">
        <h2 id="closing-heading">
          Give your next project <br />a place to move forward.
        </h2>
        <div className="closing-actions">
          <Link className="landing-action" href="/signup">
            Sign up <ArrowRightIcon size={19} aria-hidden="true" />
          </Link>
          <Link className="landing-login" href="/login">
            Log in <ArrowUpRightIcon size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="dark-footer">
      <div className="landing-container">
        <div className="dark-footer-main">
          <a className="brand-link" href="#main" aria-label="AI Work OS home">
            <Brand />
          </a>
          <nav aria-label="Footer navigation">
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#features">Dependencies</a>
            <a href="#knowledge">Knowledge</a>
            <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">
              GitHub <ArrowUpRightIcon size={14} aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </nav>
        </div>
        <div className="footer-colophon">
          <span>© 2026 AI Work OS</span>
          <span>Plan. Review. Move work forward.</span>
        </div>
      </div>
    </footer>
  );
}
