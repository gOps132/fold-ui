"use client";

import { useState } from "react";

import { FoldCalendar } from "@/registry/fold-ui/fold-calendar/fold-calendar";

export default function Demo() {
  const [day, setDay] = useState<Date | null>(null);
  return <FoldCalendar value={day} onValueChange={setDay} />;
}
