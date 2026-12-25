"use client";

import * as React from "react";
import { FileText, Image as ImageIcon, RotateCcw, Trash2 } from "lucide-react";
import {
  FoldAttachment,
  FoldAttachmentAction,
  FoldAttachmentActions,
  FoldAttachmentContent,
  FoldAttachmentDescription,
  FoldAttachmentGroup,
  FoldAttachmentMedia,
  FoldAttachmentTitle,
  FoldAttachmentTrigger,
} from "@/registry/fold-ui/fold-attachment/fold-attachment";

export default function Demo() {
  const [status, setStatus] = React.useState<"error" | "uploading" | "done">("error");
  const [progress, setProgress] = React.useState(0);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [removed, setRemoved] = React.useState(false);

  const retry = () => {
    setStatus("uploading");
    setProgress(35);
    window.setTimeout(() => setProgress(78), 220);
    window.setTimeout(() => {
      setProgress(100);
      setStatus("done");
    }, 520);
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <FoldAttachmentGroup orientation="vertical" aria-label="Message attachments">
        {!removed && (
          <FoldAttachment size="md" status="done">
            <FoldAttachmentTrigger
              aria-label="Preview spec-sheet.pdf"
              onClick={() => setSelected("spec-sheet.pdf")}
            />
            <FoldAttachmentMedia variant="file">
              <FileText size={18} aria-hidden="true" />
            </FoldAttachmentMedia>
            <FoldAttachmentContent>
              <FoldAttachmentTitle>spec-sheet.pdf</FoldAttachmentTitle>
              <FoldAttachmentDescription>420 KB · Ready</FoldAttachmentDescription>
            </FoldAttachmentContent>
            <FoldAttachmentActions>
              <FoldAttachmentAction
                aria-label="Remove spec-sheet.pdf"
                onClick={() => setRemoved(true)}
              >
                <Trash2 size={15} aria-hidden="true" />
              </FoldAttachmentAction>
            </FoldAttachmentActions>
          </FoldAttachment>
        )}

        <FoldAttachment
          size="md"
          status={status}
          progress={status === "uploading" ? progress : undefined}
          error={status === "error" ? "Upload dropped. Press retry to send again." : undefined}
        >
          <FoldAttachmentTrigger
            aria-label="Preview diagram.png"
            onClick={() => setSelected("diagram.png")}
          />
          <FoldAttachmentMedia variant="file">
            <ImageIcon size={18} aria-hidden="true" />
          </FoldAttachmentMedia>
          <FoldAttachmentContent>
            <FoldAttachmentTitle>diagram.png</FoldAttachmentTitle>
            <FoldAttachmentDescription>
              {status === "error"
                ? "1.4 MB · Failed"
                : status === "uploading"
                  ? `1.4 MB · ${progress}%`
                  : "1.4 MB · Uploaded"}
            </FoldAttachmentDescription>
          </FoldAttachmentContent>
          <FoldAttachmentActions>
            {status !== "uploading" && (
              <FoldAttachmentAction
                aria-label={status === "error" ? "Retry diagram.png" : "Simulate error"}
                onClick={status === "error" ? retry : () => setStatus("error")}
              >
                <RotateCcw size={15} aria-hidden="true" />
              </FoldAttachmentAction>
            )}
          </FoldAttachmentActions>
        </FoldAttachment>
      </FoldAttachmentGroup>

      <div className="flex min-h-6 items-center justify-between text-xs text-[var(--fold-ink-muted)]">
        <span>{selected ? `Opened ${selected}` : "Select a file or retry the failed upload."}</span>
        {removed && (
          <button
            type="button"
            className="min-h-11 px-2 text-xs font-medium text-[var(--fold-ink)] underline underline-offset-4"
            onClick={() => setRemoved(false)}
          >
            Restore file
          </button>
        )}
      </div>
    </div>
  );
}
