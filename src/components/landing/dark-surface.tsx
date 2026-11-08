import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./dark.css";

const instrument = localFont({
  src: "../../../public/fonts/InstrumentSans-latin.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-instrument",
});

export function DarkSurface({ children }: { children: ReactNode }) {
  return (
    <div className={`landing-dark ${instrument.variable}`}>{children}</div>
  );
}
