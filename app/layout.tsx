import type { Metadata, Viewport } from "next";
import { M_PLUS_1_Code, Shippori_Mincho, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/landing/theme-switch";

// Next.js's Google Fonts CSS parser tracks `currentSubset` across lines without
// resetting it after an @font-face block ends. For multi-weight static CJK fonts,
// Google Fonts emits ~120 uncommented Japanese unicode-range slices at the start
// of each weight and puts `/* latin */` last, causing every weight after the
// first to inherit `currentSubset = "latin"` and preload every Japanese slice.
// Loading one weight per call keeps each response single-weight so only the
// first-view Latin faces preload; secondary weights and all Japanese slices load
// on demand via @font-face unicode-range.
const mincho = Shippori_Mincho({
  variable: "--font-mincho",
  subsets: ["latin"],
  weight: "500",
});

const minchoSemibold = Shippori_Mincho({
  variable: "--font-mincho-600",
  subsets: ["latin"],
  weight: "600",
  adjustFontFallback: false,
});

const minchoBold = Shippori_Mincho({
  variable: "--font-mincho-700",
  subsets: ["latin"],
  weight: "700",
  preload: false,
  adjustFontFallback: false,
});

const kaku = Zen_Kaku_Gothic_New({
  variable: "--font-kaku",
  subsets: ["latin"],
  weight: "400",
});

const kakuMedium = Zen_Kaku_Gothic_New({
  variable: "--font-kaku-500",
  subsets: ["latin"],
  weight: "500",
  adjustFontFallback: false,
});

const kakuBold = Zen_Kaku_Gothic_New({
  variable: "--font-kaku-700",
  subsets: ["latin"],
  weight: "700",
  preload: false,
  adjustFontFallback: false,
});

const code = M_PLUS_1_Code({
  variable: "--font-code",
  subsets: ["latin"],
  weight: ["400", "500"],
});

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
