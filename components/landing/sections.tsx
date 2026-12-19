import { FoldSynth } from "@/components/fold-synth";
import { Code, Command } from "./copy";
import { DrawerDemo, StackDemo, UnfoldDemo } from "./demos";
import { INSTALL_ALL } from "./hero";
import { OrigamiPlayground } from "./origami-playground";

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
    <article
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-24 gap-x-12 gap-y-8 border-t border-rule pt-10 lg:grid-cols-12 lg:pt-14"
    >
      <div className={flip ? "lg:col-span-5 lg:col-start-8 lg:row-start-1" : "lg:col-span-5"}>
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
      <div className={flip ? "lg:col-span-7 lg:col-start-1 lg:row-start-1" : "lg:col-span-7"}>{demo}</div>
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

<div ref={scroller} className="h-96 overflow-auto">
  <ScrollFoldStack
    scrollContainerRef={scroller}
    reserveHeight
  >
    <ScrollFoldFlap><Promo /></ScrollFoldFlap>
    <ScrollFoldFlap><Title /></ScrollFoldFlap>
    <ScrollFoldFlap><Filters /></ScrollFoldFlap>
  </ScrollFoldStack>
  <MessageList />
</div>`;

const UNFOLD = `<ViewportUnfold angle={76}>
  <Receipt />
</ViewportUnfold>`;

const ORIGAMI = `import { OrigamiEngine, presets } from "@/lib/fold-ui/origami/engine"
import { renderer } from "@/lib/fold-ui/origami/canvas"

const scene = { ...presets.crisp, text: "Hello" }
const engine = new OrigamiEngine(scene)
const draw = renderer(canvas, engine.glyphs, scene)

engine.onFrame = draw
engine.bind(canvas) // drag, flick, tap
engine.play()`;

const USAGE = `import { FoldDrawer }
  from "@/components/ui/fold-drawer"

export function Faq() {
  const [open, setOpen] = useState(false)
  return <FoldDrawer open={open}>…</FoldDrawer>
}`;

function SectionHead({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-12 gap-y-4 lg:grid-cols-12">
      <h2 id={id} className="t-title lg:col-span-5">
        {title}
      </h2>
      <div className="t-lead max-w-[46ch] text-ink-2 lg:col-span-6 lg:col-start-7 lg:pt-2">{children}</div>
    </div>
  );
}

export function Components() {
  return (
    <section id="components" aria-labelledby="components-title" className="wrap scroll-mt-20 py-20 lg:py-28">
      <SectionHead id="components-title" title="Three components">
        <p>
          Each is one file that the shadcn CLI copies into your project, so you can read and change all of
          it. With reduced motion on, they open without the fold.
        </p>
      </SectionHead>
      <div className="mt-14 grid gap-20 lg:mt-20 lg:gap-28">
        <Component
          id="fold-drawer"
          name="FoldDrawer"
          summary="A disclosure that hinges open from its top edge instead of sliding. Closed content leaves the accessibility tree."
          props={[
            ["open", "Controlled state. Pair it with your own button."],
            ["orientation", "vertical or horizontal."],
            ["duration", "Milliseconds. 340 by default."],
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
            ["scrollContainerRef", "Fold against a scroll box instead of the page."],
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
      </div>
    </section>
  );
}

export function OrigamiText() {
  return (
    <section
      id="origami-text"
      aria-labelledby="origami-title"
      className="scroll-mt-20 border-y border-rule bg-sheet py-20 lg:py-28"
    >
      <div className="wrap">
        <SectionHead id="origami-title" title="Origami text">
          <p>
            Any word, folded from one strip of paper per letter, drawn to a canvas. Drag it, flick it, or
            type your own. The engine is plain TypeScript with no dependencies.
          </p>
        </SectionHead>
        <div className="mt-12 grid gap-x-12 gap-y-10 lg:mt-16 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <OrigamiPlayground />
          </div>
          <div className="grid content-start gap-4 lg:col-span-5">
            <Code code={ORIGAMI} file="hello.ts" />
            <p className="t-small max-w-[46ch] text-ink-2">
              Not in the registry yet. Copy{" "}
              <a href={`${REPO}/tree/main/registry/fold-ui/lib/fold-ui/origami`} className="font-medium text-ink underline underline-offset-4">
                lib/origami
              </a>{" "}
              into your project. Latin letters use Erik Demaine&apos;s strip-folding font, MIT licensed; other
              scripts are traced from the system font.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Synth() {
  return (
    <section id="fold-synth" aria-labelledby="synth-title" className="wrap scroll-mt-20 py-20 lg:py-28">
      <SectionHead id="synth-title" title="Fold Synth">
        <p>
          A toy built from the same folds. Each pad flips over when its note plays. Press the pads, play
          one of the pieces, or drop in a MIDI file.
        </p>
      </SectionHead>
      <div className="mt-12 lg:mt-16">
        <FoldSynth creaseColor="var(--fold-crease)" />
      </div>
    </section>
  );
}

export function Install() {
  return (
    <section
      id="install"
      aria-labelledby="install-title"
      className="wrap scroll-mt-20 border-t border-rule py-20 lg:py-28"
    >
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 id="install-title" className="t-title">
            Install
          </h2>
          <p className="t-lead mt-4 max-w-[34ch] text-ink-2">
            You need a shadcn/ui project with Tailwind. There are no other dependencies.
          </p>
        </div>
        <div className="grid min-w-0 gap-8 lg:col-span-7">
          <div className="grid gap-3">
            <h3 className="font-medium">Everything</h3>
            <Command command={INSTALL_ALL} />
          </div>
          <div className="grid gap-3">
            <h3 className="font-medium">One at a time</h3>
            {["fold-drawer", "scroll-fold-stack", "viewport-unfold"].map((name) => (
              <Command key={name} command={`npx shadcn@latest add ${REGISTRY}/${name}.json`} />
            ))}
          </div>
          <div className="grid gap-3">
            <h3 className="font-medium">Then import it</h3>
            <Code code={USAGE} file="faq.tsx" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="wrap flex flex-wrap items-baseline justify-between gap-x-8 gap-y-4 py-10 t-small text-ink-2">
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
        </ul>
      </div>
    </footer>
  );
}
