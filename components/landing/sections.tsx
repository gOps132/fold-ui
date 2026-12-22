import { ViewportUnfold } from "@/registry/fold-ui/viewport-unfold/viewport-unfold";
import { cn } from "@/lib/utils";
import { Code, Command } from "./copy";
import { DrawerDemo, StackDemo, UnfoldDemo } from "./demos";
import { INSTALL_ALL } from "./hero";
import { OrigamiPlayground } from "./origami-playground";
import { SvgPlayground } from "./svg-playground";

const REGISTRY = "https://fold-ui.cedrake.dev/r";
const REPO = "https://github.com/gOps132/fold-ui";

type Prop = [name: string, description: string];

function Component({
  id,
  name,
  summary,
  props,
  code,
  file,
  demo,
  flip,
}: {
  id: string;
  name: string;
  summary: string;
  props: Prop[];
  code: string;
  file: string;
  demo: React.ReactNode;
  flip?: boolean;
}) {
  return (
    <article id={id} aria-labelledby={`${id}-title`} className="frame scroll-mt-24 lg:col-span-12 lg:grid-cols-12">
      <div className={cn("leaf", flip ? "lg:col-span-5 lg:col-start-8 lg:row-start-1" : "lg:col-span-5")}>
        <h3 id={`${id}-title`} className="t-name">
          {name}
        </h3>
        <p className="mt-3 max-w-[40ch] text-ink-2">{summary}</p>
        <dl className="mt-6 grid gap-3 t-small">
          {props.map(([prop, description]) => (
            <div key={prop} className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-4">
              <dt>
                <code className="font-mono text-[0.8125rem]">{prop}</code>
              </dt>
              <dd className="text-ink-2">{description}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 grid gap-3">
          <Code code={code} file={file} />
          <Command command={`npx shadcn@latest add ${REGISTRY}/${id}.json`} />
        </div>
      </div>
      <div className={cn("leaf fold-corner bg-stage", flip ? "lg:col-span-7 lg:col-start-1 lg:row-start-1" : "lg:col-span-7")}>
        {demo}
      </div>
    </article>
  );
}

const DRAWER = `const [open, setOpen] = useState(false)

<button
  aria-expanded={open}
  onClick={() => setOpen(!open)}
>
  Details
</button>
<FoldDrawer open={open}>
  <SpecList />
</FoldDrawer>`;

const STACK = `const scroller = useRef(null)

<div ref={scroller} tabIndex={0} className="h-96 overflow-y-auto">
  <ScrollFoldStack
    reserveHeight
    scrollContainerRef={scroller}
    className="top-0"
  >
    <ScrollFoldFlap><Promo /></ScrollFoldFlap>
    <ScrollFoldFlap><Title /></ScrollFoldFlap>
  </ScrollFoldStack>
  <MessageList />
</div>`;

const UNFOLD = `<ViewportUnfold angle={76}>
  <Receipt />
</ViewportUnfold>`;

const ORIGAMI = `import { OrigamiText } from "@/components/ui/origami-text"

<OrigamiText
  text="Hello"
  preset="soft"
  scene={{ order: "center-out" }}
/>`;

const SVG = `import { OrigamiSvg } from "@/components/ui/origami-svg"

<OrigamiSvg
  svg={iconMarkup}
  label="Settings"
  onReport={(r) => r.fallback && console.warn(r.fallback)}
/>`;

const USAGE = `import { FoldDrawer }
  from "@/components/ui/fold-drawer"

export function Faq() {
  const [open, setOpen] = useState(false)
  return <FoldDrawer open={open}>…</FoldDrawer>
}`;

/*
 * Reading path. As on the cover of Wada's dictionary, every block holds one
 * phrase and sets it in a different place, yet the eye still runs down the
 * sheet in order: DOM order is the reading order, and on a narrow screen the
 * blocks stack in that same order. The anchors zigzag, so each phrase is a
 * step to the other side of the one before it.
 */
const ANCHOR = {
  "bottom-left": "items-end justify-start",
  "top-right": "items-start justify-end",
  "bottom-right": "items-end justify-end",
  centre: "items-center justify-center",
} as const;

type Anchor = keyof typeof ANCHOR;

/** A section opens with its title in a colour block and its lead in a paper block beside it. */
function SectionHead({
  id,
  title,
  lead,
  titleAt,
  leadAt,
  children,
}: {
  id: string;
  title: string;
  lead: 1 | 2 | 3;
  titleAt: Anchor;
  leadAt: Anchor;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className={cn(
          "leaf fold-corner flex min-h-24 lg:col-span-4 lg:min-h-32",
          titleAt === "top-right" && "fold-low",
          ANCHOR[titleAt],
          `leaf-${lead}`,
        )}>
        <h2
          id={id}
          className={cn(
            "t-title",
            titleAt === "centre" && "text-center",
            (titleAt === "top-right" || titleAt === "bottom-right") && "text-right",
          )}
        >
          {title}
        </h2>
      </div>
      <div aria-hidden="true" className="bolt max-lg:hidden" />
      <div className={cn("leaf flex lg:col-span-7", ANCHOR[leadAt])}>
        <div className="t-lead max-w-[46ch] text-ink-2">{children}</div>
      </div>
    </>
  );
}

export function Components() {
  return (
    <section id="components" aria-labelledby="components-title" className="frame scroll-mt-20 lg:grid-cols-12">
      <SectionHead id="components-title" title="Three components" lead={2} titleAt="bottom-left" leadAt="top-right">
        <p>
          Each is one file that the shadcn CLI copies into your project, so you can read and change all of it. This page
          is built from them: the colour list and the menu above are FoldDrawers, and each section below lays itself
          down with ViewportUnfold. With reduced motion on, they cross-fade instead.
        </p>
      </SectionHead>
      <Component
        id="fold-drawer"
        name="FoldDrawer"
        summary="A disclosure that hinges open from its top edge instead of sliding. Closed content leaves the accessibility tree."
        props={[
          ["open", "Controlled state. Pair it with your own button."],
          ["orientation", "vertical or horizontal."],
          ["spring", "Damping ratio and response. Critically damped by default."],
        ]}
        file="product-card.tsx"
        code={DRAWER}
        demo={<DrawerDemo />}
      />
      <Component
        id="scroll-fold-stack"
        name="ScrollFoldStack"
        summary="A header made of flaps that fold flat, one after another, as the content under them scrolls. Scroll back and they unfold."
        props={[
          ["order", "bottom-up or top-down."],
          ["scrollContainerRef", "Fold against a scroll box. The page by default."],
          ["reserveHeight", "Keep the space so content does not jump."],
        ]}
        file="inbox.tsx"
        code={STACK}
        demo={<StackDemo />}
        flip
      />
      <Component
        id="viewport-unfold"
        name="ViewportUnfold"
        summary="A sheet that opens out flat as it scrolls into view. Scroll back up and it folds again."
        props={[
          ["angle", "Starting fold in degrees. 76 by default."],
          ["spanRatio", "How much of the viewport the unfold takes."],
          ["onFoldChange", "Get the fold amount, 0 to 1."],
        ]}
        file="order-receipt.tsx"
        code={UNFOLD}
        demo={<UnfoldDemo />}
      />
    </section>
  );
}

/** Each section lays itself down as it arrives: the page uses its own ViewportUnfold. */
function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <ViewportUnfold angle={38} spanRatio={0.5}>
      {children}
    </ViewportUnfold>
  );
}

export function OrigamiText() {
  return (
    <Sheet>
      <section id="origami-text" aria-labelledby="origami-title" className="frame scroll-mt-20 lg:grid-cols-12">
        <SectionHead id="origami-title" title="Origami text" lead={1} titleAt="top-right" leadAt="bottom-left">
          <p>
            Any word, folded from one strip of paper per letter, drawn to a canvas. Drag it, flick it, or type your own.
            The engine is plain TypeScript with no dependencies.
          </p>
        </SectionHead>
        <div className="leaf fold-corner fold-low lg:col-span-7">
          <OrigamiPlayground />
        </div>
        <div className="leaf grid content-start gap-4 lg:col-span-5">
          <Code code={ORIGAMI} file="hello.ts" />
          <Command command={`npx shadcn@latest add ${REGISTRY}/origami-text.json`} />
          <p className="t-small max-w-[46ch] text-ink-2">
            The engine underneath is plain TypeScript in{" "}
            <code className="font-mono text-[0.8125rem]">lib/fold-ui/origami</code>, with no dependencies. Latin letters
            use Erik Demaine&apos;s strip-folding font, MIT licensed; other scripts are traced from the system font.
          </p>
        </div>
      </section>
    </Sheet>
  );
}

export function OrigamiSvgSection() {
  return (
    <Sheet>
      <section id="origami-svg" aria-labelledby="origami-svg-title" className="frame scroll-mt-20 lg:grid-cols-12">
        <SectionHead id="origami-svg-title" title="Origami SVG" lead={2} titleAt="centre" leadAt="bottom-right">
          <p>
            The same paper, folded into any SVG. Paths, curves and shapes with holes are traced to strips that lie flat
            and straight before they fold. Paste your own.
          </p>
        </SectionHead>
        <div className="leaf grid content-start gap-4 lg:col-span-5">
          <Code code={SVG} file="icon.tsx" />
          <Command command={`npx shadcn@latest add ${REGISTRY}/origami-svg.json`} />
          <p className="t-small max-w-[46ch] text-ink-2">
            Bad input never throws. Large files are simplified, and anything with nothing to fold becomes a folded
            square; <code className="font-mono text-[0.8125rem]">onReport</code> says which.
          </p>
        </div>
        <div className="leaf fold-corner fold-low lg:col-span-7">
          <SvgPlayground />
        </div>
      </section>
    </Sheet>
  );
}

export function Install() {
  return (
    <Sheet>
      <section id="install" aria-labelledby="install-title" className="frame scroll-mt-20 lg:grid-cols-12">
        <SectionHead id="install-title" title="Install" lead={1} titleAt="bottom-left" leadAt="top-right">
          <p>You need a shadcn/ui project with Tailwind. There are no other dependencies.</p>
        </SectionHead>
        <div className="leaf grid min-w-0 content-start gap-3 lg:col-span-5">
          <h3 className="font-medium">Everything</h3>
          <Command command={INSTALL_ALL} />
          <h3 className="mt-5 font-medium">Then import it</h3>
          <Code code={USAGE} file="faq.tsx" />
        </div>
        <div className="leaf grid min-w-0 content-start gap-3 lg:col-span-7">
          <h3 className="font-medium">One at a time</h3>
          {["fold-drawer", "scroll-fold-stack", "viewport-unfold", "origami-text", "origami-svg", "origami-sdk"].map((name) => (
            <Command key={name} command={`npx shadcn@latest add ${REGISTRY}/${name}.json`} />
          ))}
        </div>
      </section>
    </Sheet>
  );
}

export function Footer() {
  return (
    <footer className="wrap pb-[var(--seam)]">
      <div className="leaf mt-[var(--seam)] flex flex-wrap items-baseline justify-between gap-x-8 gap-y-4 t-small text-ink-2">
        <p>fold-ui is MIT licensed.</p>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          <li>
            <a href={REPO} className="target inline-flex items-center hover:text-ink">
              Source on GitHub
            </a>
          </li>
          <li>
            <a href={`${REGISTRY}/fold-ui.json`} className="target inline-flex items-center hover:text-ink">
              Registry JSON
            </a>
          </li>
          <li>
            <a href="https://github.com/edemaine/font-strip" className="target inline-flex items-center hover:text-ink">
              Strip-folding font by Erik Demaine
            </a>
          </li>
          <li>
            <a
              href="https://github.com/mattdesl/dictionary-of-colour-combinations"
              className="target inline-flex items-center hover:text-ink"
            >
              Colours from Sanzo Wada&apos;s Dictionary of Color Combinations
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
