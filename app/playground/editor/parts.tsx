import * as React from "react";
import { FoldCheckbox } from "@/registry/fold-ui/fold-checkbox/fold-checkbox";
import { cn } from "@/lib/utils";

/** An option on a slip of paper. Choosing it turns the slip over to its other side. */
export function Slip({ on, children, className, ...props }: { on: boolean } & Omit<React.ComponentProps<"button">, "type">) {
  return (
    <button type="button" aria-pressed={on} className={cn("p-slip target", className)} {...props}>
      <span>
        <span>{children}</span>
        <span aria-hidden="true">{children}</span>
      </span>
    </button>
  );
}

/** A plain action. */
export function Act({ children, className, ...props }: Omit<React.ComponentProps<"button">, "type">) {
  return (
    <button type="button" className={cn("p-act target", className)} {...props}>
      {children}
    </button>
  );
}

/** The registry checkbox at the size of a line of controls: four corners fold to the centre when ticked. */
export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <FoldCheckbox className="p-check target" grain={0} label={label} checked={checked} onCheckedChange={onChange} />;
}
