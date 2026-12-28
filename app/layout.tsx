import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeScript } from "@/components/landing/theme-switch";

// Google Fonts' Latin slices, unmodified, plus small subsets for the symbols the
// site shows that those slices lack. The symbol faces come first so the browser
// tries the Latin face before them and fetches them only for a missing glyph.
// Each weight is its own call so preload can differ per weight. next/font names a
// family after its const, so `declarations` puts every weight under the first
// name, and the other weights' variables fall back to it. Metric-matched
// fallback faces are in globals.css.
const minchoSymbols = localFont({
  src: [
    { path: "./fonts/shippori-mincho/500-symbols.woff2", weight: "500" },
    { path: "./fonts/shippori-mincho/600-symbols.woff2", weight: "600" },
    { path: "./fonts/shippori-mincho/700-symbols.woff2", weight: "700" },
  ],
  declarations: [{ prop: "font-family", value: "mincho" }],
  adjustFontFallback: false,
  preload: false,
});

const kakuSymbols = localFont({
  src: [
    { path: "./fonts/zen-kaku-gothic-new/400-symbols.woff2", weight: "400" },
    { path: "./fonts/zen-kaku-gothic-new/500-symbols.woff2", weight: "500" },
    { path: "./fonts/zen-kaku-gothic-new/700-symbols.woff2", weight: "700" },
  ],
  declarations: [{ prop: "font-family", value: "kaku" }],
  adjustFontFallback: false,
  preload: false,
});

const codeSymbols = localFont({
  src: [
    { path: "./fonts/m-plus-1-code/symbols.woff2", weight: "400" },
    { path: "./fonts/m-plus-1-code/symbols.woff2", weight: "500" },
  ],
  declarations: [{ prop: "font-family", value: "code" }],
  adjustFontFallback: false,
  preload: false,
});

const mincho = localFont({
  src: "./fonts/shippori-mincho/500-latin.woff2",
  weight: "500",
  variable: "--font-mincho",
  declarations: [{ prop: "font-family", value: "mincho" }],
  adjustFontFallback: false,
  fallback: ["'Shippori Mincho Fallback'"],
});

const minchoSemibold = localFont({
  src: "./fonts/shippori-mincho/600-latin.woff2",
  weight: "600",
  variable: "--font-mincho-600",
  declarations: [{ prop: "font-family", value: "mincho" }],
  adjustFontFallback: false,
  fallback: ["mincho"],
});

const minchoBold = localFont({
  src: "./fonts/shippori-mincho/700-latin.woff2",
  weight: "700",
  variable: "--font-mincho-700",
  declarations: [{ prop: "font-family", value: "mincho" }],
  adjustFontFallback: false,
  fallback: ["mincho"],
  preload: false,
});

const kaku = localFont({
  src: "./fonts/zen-kaku-gothic-new/400-latin.woff2",
  weight: "400",
  variable: "--font-kaku",
  declarations: [{ prop: "font-family", value: "kaku" }],
  adjustFontFallback: false,
  fallback: ["'Zen Kaku Gothic New Fallback'"],
});

const kakuMedium = localFont({
  src: "./fonts/zen-kaku-gothic-new/500-latin.woff2",
  weight: "500",
  variable: "--font-kaku-500",
  declarations: [{ prop: "font-family", value: "kaku" }],
  adjustFontFallback: false,
  fallback: ["kaku"],
});

const kakuBold = localFont({
  src: "./fonts/zen-kaku-gothic-new/700-latin.woff2",
  weight: "700",
  variable: "--font-kaku-700",
  declarations: [{ prop: "font-family", value: "kaku" }],
  adjustFontFallback: false,
  fallback: ["kaku"],
  preload: false,
});

const code = localFont({
  src: [
    { path: "./fonts/m-plus-1-code/latin.woff2", weight: "400" },
    { path: "./fonts/m-plus-1-code/latin.woff2", weight: "500" },
  ],
  variable: "--font-code",
  declarations: [{ prop: "font-family", value: "code" }],
  adjustFontFallback: false,
  fallback: ["'M PLUS 1 Code Fallback'"],
});

// Loaded for their @font-face rules only.
void [minchoSymbols, kakuSymbols, codeSymbols];

export const metadata: Metadata = {
  title: "fold-ui: folding components for React and shadcn/ui",
  description:
    "Hinged drawers, scroll-folding headers and sheets that unfold into view, with real perspective and crease shading. Plus an origami text engine that folds any word from paper strips.",
};

export const viewport: Viewport = {
  themeColor: "#eef0ef",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="221"
      suppressHydrationWarning
      className={`${mincho.variable} ${minchoSemibold.variable} ${minchoBold.variable} ${kaku.variable} ${kakuMedium.variable} ${kakuBold.variable} ${code.variable} antialiased`}
    >
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
