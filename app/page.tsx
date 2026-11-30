import { LandingHeader } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { ProductPreview } from "@/components/landing/product-preview";
import { Planning } from "@/components/landing/planning";
import { Execution } from "@/components/landing/features";
import { LandingFooter } from "@/components/landing/footer";
import { DarkSurface } from "@/components/landing/dark-surface";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <LandingHeader />
      <main id="main" tabIndex={-1}>
        <Hero />
        <DarkSurface>
          <ProductPreview />
          <Planning />
          <Execution />
        </DarkSurface>
      </main>
      <div className="footer-reveal">
        <div className="footer-reveal-pin">
          <LandingFooter />
        </div>
      </div>
    </>
  );
}
