import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// BL-QC-fonts — fonts are self-hosted via next/font/local.
//
// next/font/google fetched fonts.googleapis.com during every `next build`.
// Google intermittently returns a font URL without a file extension, and
// Next 14.2.15's loader dereferences a regex match on that URL with no
// null guard (@next/font/dist/google/loader.js:112), which redded the
// Next build gate on PR #264 with no code cause. The woff2 files below are
// the exact latin variable files the Google loader used to download and
// re-serve from /_next/static/media; provenance, checksums and OFL
// licences live in ./fonts/README.md, and tests/fonts pins the bytes.
//
// Keep these calls below the globals.css import so the generated
// `.variable` classes come after the `:root` fallbacks in the cascade.

// BL-BRAND-FORGEAXI — Inter is ForgeAXI's typeface (brand standard §9):
// it carries every word (one variable file, wght 100–900, serves
// display, body and stencil: globals.css aliases --font-body and
// --font-stencil to --font-display). Geist Mono stays for numbers,
// times and compact metadata, Regular only.
const sans = localFont({
  src: "./fonts/inter-latin-wght.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-display",
});

const mono = localFont({
  src: "./fonts/geist-mono-latin-400.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "ForgeAXI — Framework for Optimized Response Generation & Execution",
  description:
    "One connected pursuit. From opportunity to submission. ForgeAXI connects opportunity capture, pursuit management, response development, review, approval and submission.",
};

// BL-UI-THEME — apply the viewer's saved theme before first paint. Light
// is the default (no attribute); "dark" sets data-theme="dark", which
// globals.css keys its dark palette on. Inline so it runs before any
// stylesheet resolves; the ThemeToggle component owns changes after that.
const THEME_BOOT_SCRIPT =
  '(function(){try{if(window.localStorage.getItem("forge.theme")==="dark"){document.documentElement.setAttribute("data-theme","dark");}}catch(e){}})();';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
