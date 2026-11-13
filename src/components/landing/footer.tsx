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
                <a href="#product">Overview</a>
              </li>
              <li>
                <a href="#how-it-works">How it works</a>
              </li>
              <li>
                <a href="#features">Dependencies</a>
              </li>
              <li>
                <a href="#knowledge">Knowledge</a>
              </li>
            </ul>
          </div>
          <div>
            <h2>Workspace</h2>
            <ul>
              <li>
                <Link href="/signup" prefetch={false}>
                  Sign up
                </Link>
              </li>
              <li>
                <Link href="/login" prefetch={false}>
                  Log in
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
          sizes="(max-width: 900px) 900px, 100vw"
        />
      </div>
    </footer>
  );
}
