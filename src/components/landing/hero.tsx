import { SparkleIcon, GithubLogoIcon } from "@phosphor-icons/react/ssr";
import { ActionLink, repositoryUrl } from "./shared";

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-copy">
        <p className="announcement">
          <SparkleIcon weight="fill" size={16} aria-hidden="true" />
          AI-powered team workspace
        </p>
        <h1 id="hero-heading">
          <span>Turn ideas into </span>
          <span>execution with AI.</span>
        </h1>
        <p className="hero-subtitle">
          Plan work, uncover risks, and find answers in one workspace.
        </p>
        <div className="hero-actions">
          <ActionLink href="#product">Explore Product</ActionLink>
          <a
            className="button button-secondary"
            href={repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <GithubLogoIcon size={21} aria-hidden="true" />
            View on GitHub<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </div>
      <div className="hero-landscape" aria-hidden="true" />
    </section>
  );
}
