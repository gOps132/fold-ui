import type { Metadata, Viewport } from "next";
import { M_PLUS_1_Code, Shippori_Mincho, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/landing/theme-switch";

const mincho = Shippori_Mincho({
  variable: "--font-mincho",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const kaku = Zen_Kaku_Gothic_New({
  variable: "--font-kaku",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const code = M_PLUS_1_Code({ variable: "--font-code", subsets: ["latin"], weight: ["400", "500"] });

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
      className={`${mincho.variable} ${kaku.variable} ${code.variable} antialiased`}
    >
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
