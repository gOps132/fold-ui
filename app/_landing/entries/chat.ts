import type { ShowcaseGroup } from "./types";

export const chatGroup: ShowcaseGroup = {
  id: "chat",
  name: "Chat",
  tint: "#cfc6dc",
  entries: [
    {
      id: "fold-attachment",
      name: "Attachment",
      aliases: ["file chip", "upload preview", "file card", "document"],
      line: "Paper file slips that unfold their preview and fold away when removed.",
      fold: { kind: "book", from: "left" },
      load: () => import("../demos/attachment"),
    },
    {
      id: "fold-bubble",
      name: "Bubble",
      aliases: ["chat bubble", "speech bubble", "reply"],
      line: "Square paper turns for replies and prompts, stamped cleanly on either side.",
      fold: { kind: "crease", angle: -40 },
      load: () => import("../demos/bubble"),
    },
    {
      id: "fold-message",
      name: "Message",
      aliases: ["chat message", "conversation turn", "post"],
      line: "A full conversation turn with sender metadata, attachments, and reply actions.",
      fold: { kind: "envelope" },
      load: () => import("../demos/message"),
    },
    {
      id: "fold-message-scroller",
      name: "Message Scroller",
      aliases: ["chat list", "transcript", "feed", "scroll to bottom"],
      line: "A scrollable transcript with a jump-to-latest tab that folds up when you scroll back.",
      fold: { kind: "book", from: "bottom" },
      load: () => import("../demos/message-scroller"),
    },
    {
      id: "fold-questionnaire",
      name: "Questionnaire",
      aliases: ["survey", "wizard", "multi-step form", "quiz"],
      line: "Multi-step questions that turn from one card to the next as you answer.",
      fold: { kind: "turn", axis: "x", dir: 1 },
      load: () => import("../demos/questionnaire"),
    },
    {
      id: "fold-trace",
      name: "Trace",
      aliases: ["thinking", "reasoning", "tool steps", "chain of thought", "timeline"],
      line: "Pleated reasoning and tool steps that unfold to inspect each stage.",
      fold: { kind: "slats", axis: "x", count: 4, order: "first", zigzag: true },
      load: () => import("../demos/trace"),
    },
  ],
};
