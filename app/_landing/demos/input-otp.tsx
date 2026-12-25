"use client";

import { useState } from "react";

import {
  FoldInputOTP,
  FoldInputOTPGroup,
  FoldInputOTPSeparator,
  FoldInputOTPSlot,
  REGEXP_ONLY_DIGITS,
} from "@/registry/fold-ui/fold-input-otp/fold-input-otp";

export default function Demo() {
  const [code, setCode] = useState("482");
  return (
    <div className="grid justify-items-center gap-3">
      <FoldInputOTP
        maxLength={6}
        pattern={REGEXP_ONLY_DIGITS}
        aria-label="Dispatch code"
        value={code}
        onChange={setCode}
      >
        <FoldInputOTPGroup>
          <FoldInputOTPSlot index={0} />
          <FoldInputOTPSlot index={1} />
          <FoldInputOTPSlot index={2} />
        </FoldInputOTPGroup>
        <FoldInputOTPSeparator />
        <FoldInputOTPGroup>
          <FoldInputOTPSlot index={3} />
          <FoldInputOTPSlot index={4} />
          <FoldInputOTPSlot index={5} />
        </FoldInputOTPGroup>
      </FoldInputOTP>
      <span role="status" className="text-sm text-[var(--fold-ink-muted)]">
        {code.length === 6 ? `Code ${code} ready.` : `${code.length} of 6 digits entered.`}
      </span>
    </div>
  );
}
