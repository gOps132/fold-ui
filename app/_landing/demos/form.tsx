"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldForm, FoldFormField } from "@/registry/fold-ui/fold-form/fold-form";

const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());

export default function Demo() {
  const [status, setStatus] = useState("");
  return (
    <FoldForm
      className="w-[min(28rem,100%)]"
      defaultValues={{ recipient: "", email: "" }}
      onValidSubmit={(values) => {
        setStatus(`Sample request queued for ${values.recipient}.`);
      }}
      onInvalidSubmit={() => {
        setStatus("");
      }}
    >
      <FoldFormField
        name="recipient"
        label={<span className="font-[family-name:var(--d-serif)] text-[1.375rem]">Recipient</span>}
        required="Enter a name for the parcel."
      >
        {(field) => (
          <input
            {...field}
            type="text"
            autoComplete="off"
            placeholder="Mina Sato"
          />
        )}
      </FoldFormField>
      <FoldFormField
        name="email"
        label={<span className="font-[family-name:var(--d-serif)] text-[1.375rem]">Email</span>}
        required="Enter an email for tracking."
        validate={(value) =>
          isEmail(value) ? undefined : "Enter an email like name@example.com."
        }
        progress={(value) =>
          isEmail(value) ? 1 : value.includes("@") ? 0.5 : value ? 0.2 : 0
        }
      >
        {(field) => (
          <input
            {...field}
            type="email"
            autoComplete="off"
            placeholder="mina@example.com"
          />
        )}
      </FoldFormField>
      <div className="flex flex-wrap items-center gap-3">
        <FoldButton type="submit" variant="ink">
          Request samples
        </FoldButton>
        <span role="status" className="text-sm text-[var(--fold-ink-muted)]">
          {status}
        </span>
      </div>
    </FoldForm>
  );
}
