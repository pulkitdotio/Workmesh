import { SparkleIcon } from "@phosphor-icons/react/ssr";
import { ActionLink } from "./shared";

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
          <ActionLink href="/signup">Sign up</ActionLink>
          <ActionLink href="/login" secondary>
            Log in
          </ActionLink>
        </div>
      </div>
      <div className="hero-landscape" aria-hidden="true" />
    </section>
  );
}
