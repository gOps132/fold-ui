import type { Metadata } from "next";
import { Playground } from "./playground";
import "../../paper.css";
import "./playground.css";

export const metadata: Metadata = {
  title: "Playground: fold-ui",
  description:
    "Shape folded paper text live: start shape, order, envelope, creases, shading and spring. Copy the config as JSON or React.",
};

export default function Page() {
  return <Playground />;
}
