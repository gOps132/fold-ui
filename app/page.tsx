import type { Metadata } from "next";
import { describeStyle } from "@/registry/fold-ui/lib/fold-ui/origami/check";
import { cssProperty } from "@/registry/fold-ui/lib/fold-ui/origami/css-style";
import { STYLE } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { AgentLetter, Editor, Install, Or, ScrollFold, StyleScreen } from "./_landing/sections";
import { Showcase } from "./_landing/showcase";
import "./paper.css";
import "./_landing/landing.css";
import "./_landing/stage.css";

export const metadata: Metadata = { title: "fold-ui: components that fold" };

const settings = STYLE.map((key) => {
  const { minimum, maximum } = describeStyle(key);
  return {
    css: cssProperty(key),
    step: key === "paper" ? key : cssProperty(key).slice("--fold-".length),
    values: key === "paper" || key === "back" ? "any colour" : maximum === undefined ? "on, off" : `${minimum} to ${maximum}`,
  };
});

export default function Page() {
  return (
    <Showcase>
      <Editor />
      <StyleScreen />
      <ScrollFold />
      <Install settings={settings} />
      <Or />
      <AgentLetter />
    </Showcase>
  );
}
