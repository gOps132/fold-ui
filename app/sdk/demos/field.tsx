"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";

export default function Demo() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<"error" | "ok" | null>(null);
  return (
    <form
      noValidate
      className="grid w-full max-w-xs gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setResult(/^\S+@\S+\.\S+$/.test(email) ? "ok" : "error");
      }}
    >
      <FoldField
        label="Email"
        hint={result === "ok" ? "Looks right." : "We write once, when it ships."}
        error={result === "error" ? "Enter an email like name@example.com." : undefined}
      >
        {(props) => (
          <input
            {...props}
            type="email"
            autoComplete="email"
            className="min-h-11 w-full border border-current bg-transparent px-3.5"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setResult(null);
            }}
          />
        )}
      </FoldField>
      <FoldButton type="submit" variant="ink">
        Check
      </FoldButton>
    </form>
  );
}
