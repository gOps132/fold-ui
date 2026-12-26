"use client";

import * as React from "react";
import { FoldDatePicker } from "@/registry/fold-ui/fold-date-picker/fold-date-picker";

const FIXED_TODAY = new Date(2026, 4, 14);

export default function DatePickerDemo() {
  const [date, setDate] = React.useState<Date | null>(new Date(2026, 4, 18));

  return (
    <div className="w-full max-w-sm">
      <FoldDatePicker
        label="Dispatch date"
        name="dispatchDate"
        value={date}
        onValueChange={setDate}
        today={FIXED_TODAY}
        hint="Orders ship on weekdays."
        clearable
      />
    </div>
  );
}
