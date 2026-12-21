import type { Metadata, Viewport } from "next";
import { Azeret_Mono, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/landing/theme-switch";

// Variable with the optical-size axis, so display sizes get the tighter display cut.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

const azeretMono = Azeret_Mono({
  variable: "--font-azeret-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "fold-ui: folding components for React and shadcn/ui",
  description:
    "Hinged drawers, scroll-folding headers and sheets that unfold into view, with real perspective and crease shading. Plus an origami text engine that folds any word from paper strips.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f5e2" },
    { media: "(prefers-color-scheme: dark)", color: "#1f1d17" },
  ],
  colorScheme: "light dark",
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
      className={`${bricolage.variable} ${azeretMono.variable} antialiased`}
    >
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
