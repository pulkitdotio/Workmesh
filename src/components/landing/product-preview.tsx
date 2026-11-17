import { ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
import { DemoStamp, ProjectWindow } from "./product-scenes";

export function ProductPreview() {
  return (
    <section
      className="mm-section mm-product"
      id="product"
      aria-labelledby="product-heading"
      tabIndex={-1}
    >
      <div className="mm-container">
        <header className="mm-product-heading">
          <h2 id="product-heading">Your project after approval</h2>
          <DemoStamp />
        </header>
        <div className="mm-product-stage">
          <ProjectWindow />
        </div>
        <nav
          className="mm-product-links"
          aria-label="Explore the product examples"
        >
          <a href="#how-it-works">
            Review a proposal <ArrowUpRightIcon aria-hidden="true" />
          </a>
          <a href="#features">
            Trace dependencies <ArrowUpRightIcon aria-hidden="true" />
          </a>
          <a href="#knowledge">
            Read a source passage <ArrowUpRightIcon aria-hidden="true" />
          </a>
        </nav>
      </div>
    </section>
  );
}
