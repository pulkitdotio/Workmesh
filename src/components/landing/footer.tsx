import Image from "next/image";
import Link from "next/link";
import localFont from "next/font/local";
import { Brand } from "./shared";
import "./footer.css";

const editorial = localFont({
  src: "../../../public/fonts/STIXTwoText-latin.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  variable: "--font-footer-editorial",
});

export function FooterTransition() {
  return <div className="footer-transition" aria-hidden="true" />;
}

export function LandingFooter() {
  return (
    <footer className={`seascape-footer ${editorial.variable}`}>
      <div className="seascape-footer-content">
        <div className="seascape-footer-brand">
          <a href="#main" aria-label="AI Work OS home">
            <Brand />
          </a>
          <p className="seascape-footer-statement">
            Plan together.
            <br />
            See what depends on what.
          </p>
          <p className="seascape-footer-copyright">© 2026 AI Work OS</p>
        </div>
        <nav className="seascape-footer-nav" aria-label="Footer navigation">
          <div>
            <h2>Product</h2>
            <ul>
              <li>
                <a href="#product">
                  <span className="footer-link-label">Overview</span>
                </a>
              </li>
              <li>
                <a href="#how-it-works">
                  <span className="footer-link-label">How it works</span>
                </a>
              </li>
              <li>
                <a href="#features">
                  <span className="footer-link-label">Dependencies</span>
                </a>
              </li>
              <li>
                <a href="#knowledge">
                  <span className="footer-link-label">Knowledge</span>
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h2>Workspace</h2>
            <ul>
              <li>
                <Link href="/signup" prefetch={false}>
                  <span className="footer-link-label">Sign up</span>
                </Link>
              </li>
              <li>
                <Link href="/login" prefetch={false}>
                  <span className="footer-link-label">Log in</span>
                </Link>
              </li>
            </ul>
          </div>
        </nav>
      </div>
      <div className="seascape-footer-artwork" aria-hidden="true">
        <Image
          src="/images/footer-seascape.webp"
          alt=""
          width={1672}
          height={941}
          sizes="(max-width: 700px) 800px, (max-width: 900px) 900px, 100vw"
        />
      </div>
    </footer>
  );
}
