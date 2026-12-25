import * as React from "react";
import { cn } from "@/lib/utils";

/* Static paper type. No state and no motion, so these work in server components. */

/** Page title. */
export function FoldH1({ className, ...props }: React.ComponentPropsWithRef<"h1">) {
  return <h1 data-fold-component="typography" className={cn("fold-type-h1", className)} {...props} />;
}

/** Section heading over a ruled crease. */
export function FoldH2({ className, ...props }: React.ComponentPropsWithRef<"h2">) {
  return <h2 data-fold-component="typography" className={cn("fold-type-h2", className)} {...props} />;
}

/** Sub heading. */
export function FoldH3({ className, ...props }: React.ComponentPropsWithRef<"h3">) {
  return <h3 data-fold-component="typography" className={cn("fold-type-h3", className)} {...props} />;
}

/** Minor heading. */
export function FoldH4({ className, ...props }: React.ComponentPropsWithRef<"h4">) {
  return <h4 data-fold-component="typography" className={cn("fold-type-h4", className)} {...props} />;
}

/** Body paragraph. */
export function FoldP({ className, ...props }: React.ComponentPropsWithRef<"p">) {
  return <p data-fold-component="typography" className={cn("fold-type-p", className)} {...props} />;
}

/** Opening paragraph under a title. */
export function FoldLead({ className, ...props }: React.ComponentPropsWithRef<"p">) {
  return <p data-fold-component="typography" className={cn("fold-type-lead", className)} {...props} />;
}

/** A short line that carries weight. */
export function FoldLarge({ className, ...props }: React.ComponentPropsWithRef<"div">) {
  return <div data-fold-component="typography" className={cn("fold-type-large", className)} {...props} />;
}

/** Fine print and field notes. */
export function FoldSmall({ className, ...props }: React.ComponentPropsWithRef<"small">) {
  return <small data-fold-component="typography" className={cn("fold-type-small", className)} {...props} />;
}

/** Secondary text. */
export function FoldMuted({ className, ...props }: React.ComponentPropsWithRef<"p">) {
  return <p data-fold-component="typography" className={cn("fold-type-muted", className)} {...props} />;
}

/** Quotation with an accent edge. */
export function FoldBlockquote({ className, ...props }: React.ComponentPropsWithRef<"blockquote">) {
  return <blockquote data-fold-component="typography" className={cn("fold-type-blockquote", className)} {...props} />;
}

/** Unordered list with square marks. */
export function FoldList({ className, ...props }: React.ComponentPropsWithRef<"ul">) {
  return <ul data-fold-component="typography" className={cn("fold-type-list", className)} {...props} />;
}

/** Code inside a sentence. */
export function FoldInlineCode({ className, ...props }: React.ComponentPropsWithRef<"code">) {
  return <code data-fold-component="typography" className={cn("fold-type-code", className)} {...props} />;
}
