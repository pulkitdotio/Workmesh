import { LandingHeader } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { ProductPreview } from "@/components/landing/product-preview";
import {
  Planning,
  Dependencies,
  Knowledge,
} from "@/components/landing/features";
import { ClosingCTA, LandingFooter } from "@/components/landing/footer";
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
          <Dependencies />
          <Knowledge />
          <ClosingCTA />
        </DarkSurface>
      </main>
      <DarkSurface>
        <LandingFooter />
      </DarkSurface>
    </>
  );
}
