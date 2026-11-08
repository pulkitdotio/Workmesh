import { ArrowUpRightIcon, ArrowRightIcon } from "@phosphor-icons/react/ssr";
import { Brand, repositoryUrl } from "./shared";

export function ClosingCTA() {
  return (
    <section className="closing-invitation" aria-labelledby="closing-heading">
      <div className="landing-container closing-layout">
        <div>
          <h2 id="closing-heading">See how the work connects.</h2>
          <p>Explore the project, from a proposed plan to a cited answer.</p>
        </div>
        <a
          className="repository-action"
          href={repositoryUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Explore on GitHub
          <ArrowUpRightIcon size={19} aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="dark-footer">
      <div className="landing-container">
        <div className="dark-footer-main">
          <a className="brand-link" href="#" aria-label="AI Work OS home">
            <Brand />
          </a>
          <nav aria-label="Footer navigation">
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#features">Dependencies</a>
            <a href="#knowledge">Knowledge</a>
            <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">
              GitHub
              <ArrowRightIcon size={14} aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </nav>
        </div>
        <div className="footer-colophon">
          <span>© 2026 AI Work OS</span>
          <span>Independently built. Human decisions, traceable work.</span>
        </div>
      </div>
    </footer>
  );
}
