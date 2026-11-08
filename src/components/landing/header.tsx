"use client";

import { useEffect, useRef, useState } from "react";
import { ListIcon, XIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import { Brand, repositoryUrl } from "./shared";

const links = [
  ["Product", "#product"],
  ["Features", "#features"],
  ["How it works", "#how-it-works"],
] as const;

export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !header.current?.contains(event.target)
      )
        setOpen(false);
    }
    const desktop = matchMedia("(min-width: 761px)");
    const close = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    desktop.addEventListener("change", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      desktop.removeEventListener("change", close);
    };
  }, [open]);

  function followSection() {
    setOpen(false);
    // The destination receives focus after an in-page navigation on mobile.
  }

  return (
    <header className="landing-header" ref={header}>
      <a
        className="brand-link"
        href="#"
        aria-label="AI Work OS home"
        onClick={() => setOpen(false)}
      >
        <Brand />
      </a>
      <nav className="desktop-nav" aria-label="Main navigation">
        {links.map(([label, href]) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </nav>
      <a className="nav-cta" href="#product">
        Explore Product <ArrowUpRightIcon size={15} aria-hidden="true" />
      </a>
      <button
        className="menu-toggle"
        ref={toggle}
        type="button"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="mobile-navigation"
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <XIcon size={22} aria-hidden="true" />
        ) : (
          <ListIcon size={22} aria-hidden="true" />
        )}
      </button>
      <nav
        id="mobile-navigation"
        className="mobile-nav"
        aria-label="Mobile navigation"
        hidden={!open}
      >
        {links.map(([label, href]) => (
          <a key={href} href={href} onClick={followSection}>
            {label}
            <ArrowUpRightIcon size={18} aria-hidden="true" />
          </a>
        ))}
        <a
          href={repositoryUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setOpen(false)}
        >
          GitHub<span className="sr-only"> (opens in a new tab)</span>
          <ArrowUpRightIcon size={18} aria-hidden="true" />
        </a>
      </nav>
    </header>
  );
}
