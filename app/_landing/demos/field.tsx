"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";

const valid = (email: string) => /^\S+@\S+\.\S+$/.test(email);

export default function Demo() {
  const [email, setEmail] = useState("");
  const [wrong, setWrong] = useState(false);
  const ok = valid(email);
  return (
    <form
      noValidate
      // A fixed height, so the slip pushes the button down without recentring the form.
      className="grid h-[14.1rem] w-[min(30rem,100%)] grid-cols-[minmax(0,1fr)] content-start gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setWrong(!ok);
      }}
    >
      <FoldField
        label={<span className="d-m">Email</span>}
        error={wrong ? "Enter an email like name@example.com." : undefined}
        progress={ok ? 1 : email.includes("@") ? 84 / 180 : email ? 38 / 180 : 0}
      >
        {(props) => (
          <input
            {...props}
            type="email"
            autoComplete="off"
            placeholder="name@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setWrong(false);
            }}
          />
        )}
      </FoldField>
      <div className="flex items-center gap-4">
        <FoldButton type="submit" variant="ink" size="lg">
          Check
        </FoldButton>
        <span role="status" className="text-[var(--fold-ink-muted)]">
          {ok ? "Looks right." : ""}
        </span>
      </div>
    </form>
  );
}
