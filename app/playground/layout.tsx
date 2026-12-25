import { PlaygroundShell } from "./playground-shell";
import "../paper.css";
import "./editor/playground.css";
import "./canvas.css";

export default function PlaygroundLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PlaygroundShell />
      {children}
    </>
  );
}
