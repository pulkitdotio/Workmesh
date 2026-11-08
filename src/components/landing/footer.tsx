import { ArrowUpRightIcon, GithubLogoIcon } from "@phosphor-icons/react/ssr";
import { ActionLink, Brand, repositoryUrl } from "./shared";

export function LandingFooter() {
  return (
    <>
      <section className="closing-section" aria-labelledby="closing-heading">
        <div className="container closing-inner">
          <div>
            <h2 id="closing-heading">
              Less scattered.
              <br />
              <span>More moving forward.</span>
            </h2>
            <p>Give your next idea a clear path to execution.</p>
          </div>
          <ActionLink href={repositoryUrl} external>
            Explore on GitHub
          </ActionLink>
        </div>
      </section>
      <footer className="landing-footer">
        <div className="container">
          <div className="footer-top">
            <a className="brand-link" href="#" aria-label="AI Work OS home">
              <Brand />
            </a>
            <nav aria-label="Footer navigation">
              <a href="#product">Product</a>
              <a href="#features">Features</a>
              <a href="#how-it-works">How it works</a>
              <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">
                <GithubLogoIcon size={17} aria-hidden="true" />
                GitHub
                <ArrowUpRightIcon size={13} aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </nav>
          </div>
          <div className="footer-bottom">
            <span>© 2026 AI Work OS</span>
            <span>An independently built project.</span>
          </div>
        </div>
      </footer>
    </>
  );
}
