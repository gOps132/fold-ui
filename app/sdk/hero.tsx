"use client";

import dynamic from "next/dynamic";

const Word = dynamic(() => import("./hero-word"), { ssr: false });

export function Hero() {
  return <Word />;
}
