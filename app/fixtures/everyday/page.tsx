import type { Metadata } from "next";
import AlertDemo from "@/app/_landing/demos/alert";
import TextareaDemo from "@/app/_landing/demos/textarea";
import RadioGroupDemo from "@/app/_landing/demos/radio-group";
import ToggleGroupDemo from "@/app/_landing/demos/toggle-group";
import SliderDemo from "@/app/_landing/demos/slider";
import PaginationDemo from "@/app/_landing/demos/pagination";
import PopoverDemo from "@/app/_landing/demos/popover";
import AlertDialogDemo from "@/app/_landing/demos/alert-dialog";
import ComboboxDemo from "@/app/_landing/demos/combobox";
import CommandDemo from "@/app/_landing/demos/command";
import CarouselDemo from "@/app/_landing/demos/carousel";
import DatePickerDemo from "@/app/_landing/demos/date-picker";

export const metadata: Metadata = {
  title: "Fold Everyday fixtures",
  robots: { index: false, follow: false },
};

const DEMOS: { id: string; title: string; Component: React.ComponentType }[] = [
  { id: "alert", title: "Alert", Component: AlertDemo },
  { id: "textarea", title: "Textarea", Component: TextareaDemo },
  { id: "radio-group", title: "Radio Group", Component: RadioGroupDemo },
  { id: "toggle-group", title: "Toggle Group", Component: ToggleGroupDemo },
  { id: "slider", title: "Slider", Component: SliderDemo },
  { id: "pagination", title: "Pagination", Component: PaginationDemo },
  { id: "popover", title: "Popover", Component: PopoverDemo },
  { id: "alert-dialog", title: "Alert Dialog", Component: AlertDialogDemo },
  { id: "combobox", title: "Combobox", Component: ComboboxDemo },
  { id: "command", title: "Command", Component: CommandDemo },
  { id: "carousel", title: "Carousel", Component: CarouselDemo },
  { id: "date-picker", title: "Date Picker", Component: DatePickerDemo },
];

export default function Page() {
  return (
    <main className="mx-auto grid w-full max-w-4xl gap-10 px-4 py-10">
      <header className="border-b border-[var(--fold-rule)] pb-4">
        <h1 className="text-2xl font-medium tracking-tight">Everyday fixtures</h1>
      </header>
      {DEMOS.map(({ id, title, Component }) => (
        <section
          key={id}
          id={`fixture-${id}`}
          data-fixture={id}
          className="grid justify-items-center gap-4 border border-[var(--fold-rule)] bg-[var(--fold-stage)] p-6"
        >
          <h2 className="w-full border-b border-[var(--fold-rule)] pb-2 text-xs font-medium uppercase tracking-widest text-[var(--fold-ink-muted)]">
            {title}
          </h2>
          <div className="flex w-full justify-center py-2">
            <Component />
          </div>
        </section>
      ))}
    </main>
  );
}
