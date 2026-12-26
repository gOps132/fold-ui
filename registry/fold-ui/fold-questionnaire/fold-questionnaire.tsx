"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { FoldPages } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldQuestionnaireValue = string | string[];
export type FoldQuestionnaireValues = Record<string, FoldQuestionnaireValue>;
export type FoldQuestionnaireItemType = "single" | "multiple" | "text";

type StepMeta = {
  index: number;
  name: string;
  type: FoldQuestionnaireItemType;
  required: boolean;
  skippable: boolean;
  disabled: boolean;
  errorMessage?: string;
};

type QuestionnaireContextValue = {
  idBase: string;
  step: number;
  total: number;
  currentStep: StepMeta | null;
  values: FoldQuestionnaireValues;
  error: string | null;
  disabled: boolean;
  speed: number;
  setAnswer: (name: string, value: FoldQuestionnaireValue) => void;
  toggleAnswer: (name: string, option: string) => void;
  goPrevious: () => void;
  goNext: () => void;
  goSkip: () => void;
};

type ItemContextValue = {
  meta: StepMeta;
  live: boolean;
  titleId: string;
  descriptionId: string;
  errorId: string;
  firstChoiceValue: string | null;
};

const QuestionnaireContext = React.createContext<QuestionnaireContextValue | null>(null);
const ItemContext = React.createContext<ItemContextValue | null>(null);

function flattenChildren(children: React.ReactNode): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  React.Children.forEach(children, (child) => {
    if (React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment) {
      out.push(...flattenChildren(child.props.children));
    } else if (child !== null && child !== undefined && typeof child !== "boolean") {
      out.push(child);
    }
  });
  return out;
}

function findFirstChoiceValue(children: React.ReactNode): string | null {
  let found: string | null = null;
  const walk = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (node) => {
      if (found !== null || !React.isValidElement<{ value?: string; disabled?: boolean; children?: React.ReactNode }>(node)) {
        return;
      }
      if (node.type === FoldQuestionnaireChoice && !node.props.disabled && typeof node.props.value === "string") {
        found = node.props.value;
        return;
      }
      if (node.props.children) walk(node.props.children);
    });
  };
  walk(children);
  return found;
}

function hasAnswer(meta: StepMeta, values: FoldQuestionnaireValues): boolean {
  const raw = values[meta.name];
  if (meta.type === "multiple") {
    return Array.isArray(raw) && raw.length > 0;
  }
  return typeof raw === "string" && raw.trim().length > 0;
}

export type FoldQuestionnaireItemProps = React.HTMLAttributes<HTMLDivElement> & {
  name: string;
  type?: FoldQuestionnaireItemType;
  required?: boolean;
  skippable?: boolean;
  disabled?: boolean;
  errorMessage?: string;
};

/**
 * Single question step inside FoldQuestionnaire.
 */
export const FoldQuestionnaireItem = React.forwardRef<HTMLDivElement, FoldQuestionnaireItemProps>(
  function FoldQuestionnaireItem(
    { name, type = "single", required = false, skippable = false, disabled = false, errorMessage, className, children, ...rest },
    ref,
  ) {
    void errorMessage;
    return (
      <div
        ref={ref}
        data-fold-questionnaire-item=""
        data-name={name}
        data-type={type}
        data-required={required ? "true" : undefined}
        data-skippable={skippable ? "true" : undefined}
        data-disabled={disabled ? "true" : undefined}
        className={cn("flex min-w-0 flex-col gap-3", className)}
        {...rest}
      >
        {children}
      </div>
    );
  },
);

export type FoldQuestionnaireProps = Omit<React.FormHTMLAttributes<HTMLFormElement>, "onSubmit"> & {
  step?: number;
  defaultStep?: number;
  onStepChange?: (step: number) => void;
  values?: FoldQuestionnaireValues;
  defaultValues?: FoldQuestionnaireValues;
  onValuesChange?: (values: FoldQuestionnaireValues) => void;
  onComplete?: (values: FoldQuestionnaireValues) => void;
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  disabled?: boolean;
  tone?: SheetTone;
  grain?: number;
  speed?: number;
};

/**
 * Multi-step questionnaire on cut paper. Stepping forward or back folds the
 * current question page over, and validation errors hinge down on a paper slip.
 */
export const FoldQuestionnaire = React.forwardRef<HTMLFormElement, FoldQuestionnaireProps>(
  function FoldQuestionnaire(
    {
      step: controlledStep,
      defaultStep = 0,
      onStepChange,
      values: controlledValues,
      defaultValues = {},
      onValuesChange,
      onComplete,
      onSubmit,
      onKeyDown,
      disabled = false,
      tone = "surface",
      grain = 0,
      speed = 1,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const idBase = React.useId();
    const formRef = React.useRef<HTMLFormElement | null>(null);
    const [internalStep, setInternalStep] = React.useState(defaultStep);
    const [internalValues, setInternalValues] = React.useState<FoldQuestionnaireValues>(defaultValues);
    const [error, setError] = React.useState<string | null>(null);

    const setRefs = React.useCallback(
      (node: HTMLFormElement | null) => {
        formRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const nodes = flattenChildren(children);
    const before: React.ReactNode[] = [];
    const itemElements: React.ReactElement<FoldQuestionnaireItemProps>[] = [];
    const after: React.ReactNode[] = [];

    for (const node of nodes) {
      if (React.isValidElement<FoldQuestionnaireItemProps>(node) && node.type === FoldQuestionnaireItem) {
        itemElements.push(node);
      } else if (itemElements.length === 0) {
        before.push(node);
      } else {
        after.push(node);
      }
    }

    const total = itemElements.length;
    const rawStep = controlledStep ?? internalStep;
    const step = total > 0 ? Math.max(0, Math.min(rawStep, total - 1)) : 0;
    const values = controlledValues ?? internalValues;

    const stepsMeta: StepMeta[] = itemElements.map((el, index) => ({
      index,
      name: el.props.name,
      type: el.props.type ?? "single",
      required: Boolean(el.props.required),
      skippable: Boolean(el.props.skippable),
      disabled: disabled || Boolean(el.props.disabled),
      errorMessage: el.props.errorMessage,
    }));

    const currentStep = stepsMeta[step] ?? null;

    const setStep = React.useCallback(
      (next: number) => {
        const bounded = total > 0 ? Math.max(0, Math.min(next, total - 1)) : 0;
        if (controlledStep === undefined) setInternalStep(bounded);
        onStepChange?.(bounded);
        setError(null);
      },
      [controlledStep, onStepChange, total],
    );

    const commitValues = React.useCallback(
      (next: FoldQuestionnaireValues) => {
        if (controlledValues === undefined) setInternalValues(next);
        onValuesChange?.(next);
        setError(null);
      },
      [controlledValues, onValuesChange],
    );

    const setAnswer = React.useCallback(
      (name: string, value: FoldQuestionnaireValue) => {
        if (disabled) return;
        commitValues({ ...values, [name]: value });
      },
      [commitValues, disabled, values],
    );

    const toggleAnswer = React.useCallback(
      (name: string, option: string) => {
        if (disabled) return;
        const current = Array.isArray(values[name]) ? values[name] : [];
        const next = current.includes(option)
          ? current.filter((v) => v !== option)
          : [...current, option];
        commitValues({ ...values, [name]: next });
      },
      [commitValues, disabled, values],
    );

    const validateCurrent = React.useCallback((): boolean => {
      if (!currentStep) return true;
      if (currentStep.required && !hasAnswer(currentStep, values)) {
        setError(
          currentStep.errorMessage ??
            (currentStep.type === "text"
              ? "Enter an answer to continue."
              : "Select an answer to continue."),
        );
        return false;
      }
      setError(null);
      return true;
    }, [currentStep, values]);

    const goPrevious = React.useCallback(() => {
      if (disabled || step <= 0) return;
      setStep(step - 1);
    }, [disabled, setStep, step]);

    const goNext = React.useCallback(() => {
      if (disabled || step >= total - 1) return;
      if (!validateCurrent()) return;
      setStep(step + 1);
    }, [disabled, setStep, step, total, validateCurrent]);

    const goSkip = React.useCallback(() => {
      if (disabled || !currentStep?.skippable) return;
      if (step < total - 1) {
        setStep(step + 1);
      } else {
        setError(null);
        onComplete?.(values);
      }
    }, [currentStep, disabled, onComplete, setStep, step, total, values]);

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
      if (disabled) {
        e.preventDefault();
        return;
      }
      if (!validateCurrent()) {
        e.preventDefault();
        return;
      }
      if (step < total - 1) {
        e.preventDefault();
        setStep(step + 1);
        return;
      }
      onComplete?.(values);
      onSubmit?.(e);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented || disabled || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (e.key.length === 1) {
        const wanted = e.key.toLowerCase();
        const liveHost = formRef.current?.querySelector('[data-fold-questionnaire-live="true"]');
        const escaped =
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(wanted)
            : wanted.replace(/["\\]/g, "\\$&");
        const match = liveHost?.querySelector<HTMLButtonElement>(
          `[data-fold-choice-shortcut="${escaped}"]:not(:disabled)`,
        );
        if (match) {
          e.preventDefault();
          match.focus();
          match.click();
        }
      }
    };

    const ctx = React.useMemo<QuestionnaireContextValue>(
      () => ({
        idBase,
        step,
        total,
        currentStep,
        values,
        error,
        disabled,
        speed,
        setAnswer,
        toggleAnswer,
        goPrevious,
        goNext,
        goSkip,
      }),
      [
        idBase,
        step,
        total,
        currentStep,
        values,
        error,
        disabled,
        speed,
        setAnswer,
        toggleAnswer,
        goPrevious,
        goNext,
        goSkip,
      ],
    );

    const renderPage = (pageIndex: number, live: boolean) => {
      const el = itemElements[pageIndex];
      const meta = stepsMeta[pageIndex];
      if (!el || !meta) return null;
      const itemCtx: ItemContextValue = {
        meta,
        live,
        titleId: `${idBase}-step-${pageIndex}-title`,
        descriptionId: `${idBase}-step-${pageIndex}-desc`,
        errorId: `${idBase}-error`,
        firstChoiceValue: findFirstChoiceValue(el.props.children),
      };
      return (
        <ItemContext.Provider value={itemCtx}>
          <div data-fold-questionnaire-live={live ? "true" : "false"} className="min-w-0 py-1">
            {el}
          </div>
        </ItemContext.Provider>
      );
    };

    return (
      <QuestionnaireContext.Provider value={ctx}>
        <form
          ref={setRefs}
          noValidate
          data-fold-component="questionnaire"
          data-step={step}
          data-disabled={disabled ? "true" : undefined}
          className={cn("fold-questionnaire min-w-0 max-w-full", disabled && "opacity-60", className)}
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
          {...rest}
        >
          {/* Mirror answered values into hidden inputs so native FormData always includes every step. */}
          {stepsMeta.map((meta) => {
            const val = values[meta.name];
            if (val === undefined) return null;
            if (meta.type === "text" && meta.index === step) return null;
            if (Array.isArray(val)) {
              return val.map((v) => (
                <input key={`${meta.name}:${v}`} type="hidden" name={meta.name} value={v} />
              ));
            }
            if (val === "") return null;
            return <input key={meta.name} type="hidden" name={meta.name} value={val} />;
          })}

          <Sheet
            tone={tone}
            grain={grain}
            speed={speed}
            className="fold-questionnaire-sheet flex min-w-0 flex-col gap-4 border border-[var(--fold-rule)] bg-none p-5"
          >
            {before}
            {total > 0 && <FoldPages page={step} render={renderPage} className="min-w-0" />}
            {after}
          </Sheet>
        </form>
      </QuestionnaireContext.Provider>
    );
  },
);

export type FoldQuestionnaireProgressProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * Step counter and folded progress crease tracking questionnaire completion.
 */
export const FoldQuestionnaireProgress = React.forwardRef<
  HTMLDivElement,
  FoldQuestionnaireProgressProps
>(function FoldQuestionnaireProgress({ className, ...rest }, ref) {
  const ctx = React.useContext(QuestionnaireContext);
  const reduced = useReducedMotion();
  const fillRef = React.useRef<HTMLSpanElement>(null);
  const total = Math.max(1, ctx?.total ?? 1);
  const current = Math.min(total, (ctx?.step ?? 0) + 1);
  const ratio = current / total;
  const fast = clamp(ctx?.speed ?? 1, 0.25, 4);

  const spring = useSpring(
    ratio,
    (v) => {
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${clamp(v, 0, 1).toFixed(4)})`;
      }
    },
    { k: 170 * fast * fast, c: 23 * fast, eps: 0.002 },
  );

  React.useLayoutEffect(() => {
    if (!fillRef.current) return;
    fillRef.current.style.transform = `scaleX(${(reduced ? ratio : clamp(spring.get(), 0, 1)).toFixed(4)})`;
  }, [ratio, reduced, spring]);

  return (
    <div
      ref={ref}
      role="progressbar"
      aria-label="Questionnaire progress"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current}
      data-fold-questionnaire-progress=""
      className={cn("fold-questionnaire-progress flex flex-col gap-1.5", className)}
      {...rest}
    >
      <div className="flex items-center justify-between text-xs text-[var(--sheet-muted,var(--fold-ink-muted))]">
        <span>
          Step {current} of {total}
        </span>
        {ctx?.currentStep?.skippable && <span>Optional</span>}
      </div>
      <div className="fold-questionnaire-track h-1 w-full overflow-hidden bg-[var(--fold-stage)]">
        <span ref={fillRef} className="fold-questionnaire-track-fill block h-full w-full bg-[var(--fold-accent)]" />
      </div>
    </div>
  );
});

export type FoldQuestionnaireTitleProps = React.HTMLAttributes<HTMLHeadingElement>;

export const FoldQuestionnaireTitle = React.forwardRef<
  HTMLHeadingElement,
  FoldQuestionnaireTitleProps
>(function FoldQuestionnaireTitle({ className, id, ...rest }, ref) {
  const item = React.useContext(ItemContext);
  return (
    <h3
      ref={ref}
      id={item?.live ? (id ?? item.titleId) : undefined}
      data-fold-questionnaire-title=""
      className={cn("text-lg font-medium leading-snug text-[var(--sheet-fg,var(--fold-ink))]", className)}
      {...rest}
    />
  );
});

export type FoldQuestionnaireDescriptionProps = React.HTMLAttributes<HTMLParagraphElement>;

export const FoldQuestionnaireDescription = React.forwardRef<
  HTMLParagraphElement,
  FoldQuestionnaireDescriptionProps
>(function FoldQuestionnaireDescription({ className, id, ...rest }, ref) {
  const item = React.useContext(ItemContext);
  return (
    <p
      ref={ref}
      id={item?.live ? (id ?? item.descriptionId) : undefined}
      data-fold-questionnaire-description=""
      className={cn("text-sm text-[var(--sheet-muted,var(--fold-ink-muted))]", className)}
      {...rest}
    />
  );
});

export type FoldQuestionnaireChoicesProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldQuestionnaireChoices = React.forwardRef<
  HTMLDivElement,
  FoldQuestionnaireChoicesProps
>(function FoldQuestionnaireChoices({ className, onKeyDown, ...rest }, ref) {
  const q = React.useContext(QuestionnaireContext);
  const item = React.useContext(ItemContext);
  const isSingle = (item?.meta.type ?? "single") === "single";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (!isSingle || !item?.live || !q) return;
    if (
      e.key !== "ArrowDown" &&
      e.key !== "ArrowRight" &&
      e.key !== "ArrowUp" &&
      e.key !== "ArrowLeft"
    ) {
      return;
    }
    const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
    if (radios.length === 0) return;
    e.preventDefault();
    const active = document.activeElement as HTMLButtonElement | null;
    const currentIndex = radios.indexOf(active!);
    const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    const nextIndex = currentIndex < 0 ? 0 : (currentIndex + delta + radios.length) % radios.length;
    const target = radios[nextIndex];
    if (!target) return;
    target.focus();
    const val = target.dataset.value;
    if (val !== undefined) q.setAnswer(item.meta.name, val);
  };

  return (
    <div
      ref={ref}
      role={isSingle ? "radiogroup" : "group"}
      aria-labelledby={item?.live ? item.titleId : undefined}
      aria-describedby={item?.live ? item.descriptionId : undefined}
      aria-required={item?.meta.required || undefined}
      data-fold-questionnaire-choices=""
      className={cn("flex min-w-0 flex-col gap-2", className)}
      onKeyDown={handleKeyDown}
      {...rest}
    />
  );
});

export type FoldQuestionnaireChoiceProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "value"
> & {
  value: string;
  shortcut?: string;
};

/**
 * Single or multiple choice option strip with optional keyboard shortcut badge.
 */
export const FoldQuestionnaireChoice = React.forwardRef<
  HTMLButtonElement,
  FoldQuestionnaireChoiceProps
>(function FoldQuestionnaireChoice(
  { value, shortcut, disabled, className, children, onClick, ...rest },
  ref,
) {
  const q = React.useContext(QuestionnaireContext);
  const item = React.useContext(ItemContext);
  const isSingle = (item?.meta.type ?? "single") === "single";
  const isDisabled = disabled || Boolean(item?.meta.disabled) || Boolean(q?.disabled);
  const raw = item && q ? q.values[item.meta.name] : undefined;
  const checked = isSingle
    ? raw === value
    : Array.isArray(raw) && raw.includes(value);

  const hasSelectedRadio = isSingle && typeof raw === "string" && raw.length > 0;
  const tabIndex = !item?.live || isDisabled
    ? -1
    : isSingle
      ? checked || (!hasSelectedRadio && item.firstChoiceValue === value)
        ? 0
        : -1
      : 0;

  return (
    <button
      ref={ref}
      type="button"
      role={isSingle ? "radio" : "checkbox"}
      aria-checked={checked}
      disabled={isDisabled}
      tabIndex={tabIndex}
      data-fold-questionnaire-choice=""
      data-value={value}
      data-checked={checked ? "true" : "false"}
      data-fold-choice-shortcut={shortcut ? shortcut.toLowerCase() : undefined}
      className={cn(
        "fold-questionnaire-choice flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-3 border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-50",
        checked
          ? "border-[var(--fold-rule-strong)] bg-[var(--fold-block-ink)] text-[var(--fold-on-ink)]"
          : "border-[var(--fold-rule)] bg-[var(--fold-surface)] text-[var(--fold-ink)]",
        className,
      )}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || isDisabled || !item || !q) return;
        if (isSingle) q.setAnswer(item.meta.name, value);
        else q.toggleAnswer(item.meta.name, value);
      }}
      {...rest}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {shortcut && (
          <kbd
            aria-hidden="true"
            className={cn(
              "inline-flex h-6 w-6 shrink-0 items-center justify-center border text-xs font-semibold uppercase",
              checked
                ? "border-[var(--fold-on-ink)] text-[var(--fold-on-ink)]"
                : "border-[var(--fold-rule)] text-[var(--fold-ink-muted)]",
            )}
          >
            {shortcut}
          </kbd>
        )}
        <span className="min-w-0 break-words">{children}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-5 w-5 shrink-0 items-center justify-center border",
          checked
            ? "border-[var(--fold-on-ink)] bg-[var(--fold-on-ink)] text-[var(--fold-block-ink)]"
            : "border-[var(--fold-rule)]",
        )}
      >
        {checked && <Check size={13} strokeWidth={2.5} />}
      </span>
    </button>
  );
});

export type FoldQuestionnaireInputProps = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * Freeform text input inside a questionnaire step.
 */
export const FoldQuestionnaireInput = React.forwardRef<
  HTMLInputElement,
  FoldQuestionnaireInputProps
>(function FoldQuestionnaireInput({ type = "text", disabled, className, onChange, ...rest }, ref) {
  const q = React.useContext(QuestionnaireContext);
  const item = React.useContext(ItemContext);
  const isDisabled = disabled || Boolean(item?.meta.disabled) || Boolean(q?.disabled);
  const raw = item && q ? q.values[item.meta.name] : "";
  const val = typeof raw === "string" ? raw : "";

  return (
    <input
      ref={ref}
      type={type}
      name={item?.live ? item.meta.name : undefined}
      value={val}
      disabled={isDisabled}
      tabIndex={item?.live ? undefined : -1}
      aria-labelledby={item?.live ? item.titleId : undefined}
      aria-describedby={item?.live ? item.descriptionId : undefined}
      aria-invalid={item?.live && q?.error ? true : undefined}
      data-fold-questionnaire-input=""
      className={cn(
        "fold-questionnaire-input min-h-11 w-full min-w-0 border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-3 py-2 text-sm text-[var(--fold-ink)] placeholder:text-[var(--fold-ink-muted)] focus-visible:border-[var(--fold-rule-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      onChange={(e) => {
        onChange?.(e);
        if (item && q) q.setAnswer(item.meta.name, e.target.value);
      }}
      {...rest}
    />
  );
});

export type FoldQuestionnaireErrorProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * Validation error slip that hinges open beneath the active step.
 */
export const FoldQuestionnaireError = React.forwardRef<HTMLDivElement, FoldQuestionnaireErrorProps>(
  function FoldQuestionnaireError({ className, ...rest }, ref) {
    const q = React.useContext(QuestionnaireContext);
    const open = Boolean(q?.error);
    const [lastText, setLastText] = React.useState<string>("");
    if (q?.error && q.error !== lastText) setLastText(q.error);

    if (!lastText && !open) return null;

    return (
      <Crease mode="hinge" edge="top" open={open} speed={q?.speed ?? 1} className="w-full">
        <div
          ref={ref}
          id={q ? `${q.idBase}-error` : undefined}
          role={open ? "alert" : undefined}
          data-fold-questionnaire-error=""
          className={cn(
            "fold-questionnaire-error border border-[var(--fold-accent)] bg-[var(--fold-accent)] px-3 py-2 text-xs font-medium text-[var(--fold-accent-ink)]",
            className,
          )}
          {...rest}
        >
          {lastText}
        </div>
      </Crease>
    );
  },
);

export type FoldQuestionnaireButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldQuestionnairePrevious = React.forwardRef<
  HTMLButtonElement,
  FoldQuestionnaireButtonProps
>(function FoldQuestionnairePrevious({ type = "button", disabled, className, onClick, children = "Back", ...rest }, ref) {
  const q = React.useContext(QuestionnaireContext);
  const isDisabled = disabled || Boolean(q?.disabled) || (q?.step ?? 0) <= 0;
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      data-fold-questionnaire-previous=""
      className={cn(
        "fold-questionnaire-nav inline-flex min-h-11 items-center justify-center border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-4 text-sm font-medium text-[var(--fold-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) q?.goPrevious();
      }}
      {...rest}
    >
      {children}
    </button>
  );
});

export const FoldQuestionnaireSkip = React.forwardRef<
  HTMLButtonElement,
  FoldQuestionnaireButtonProps
>(function FoldQuestionnaireSkip({ type = "button", disabled, className, onClick, children = "Skip", ...rest }, ref) {
  const q = React.useContext(QuestionnaireContext);
  if (!q?.currentStep?.skippable) return null;
  const isDisabled = disabled || q.disabled;
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      data-fold-questionnaire-skip=""
      className={cn(
        "fold-questionnaire-nav inline-flex min-h-11 items-center justify-center border border-transparent px-3 text-sm font-medium text-[var(--fold-ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) q.goSkip();
      }}
      {...rest}
    >
      {children}
    </button>
  );
});

export const FoldQuestionnaireNext = React.forwardRef<
  HTMLButtonElement,
  FoldQuestionnaireButtonProps
>(function FoldQuestionnaireNext({ type = "button", disabled, className, onClick, children = "Next", ...rest }, ref) {
  const q = React.useContext(QuestionnaireContext);
  if (q && q.total > 0 && q.step >= q.total - 1) return null;
  const isDisabled = disabled || Boolean(q?.disabled);
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      data-fold-questionnaire-next=""
      className={cn(
        "fold-questionnaire-nav inline-flex min-h-11 items-center justify-center border border-[var(--fold-rule-strong)] bg-[var(--fold-block-ink)] px-4 text-sm font-medium text-[var(--fold-on-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) q?.goNext();
      }}
      {...rest}
    >
      {children}
    </button>
  );
});

export const FoldQuestionnaireSubmit = React.forwardRef<
  HTMLButtonElement,
  FoldQuestionnaireButtonProps
>(function FoldQuestionnaireSubmit({ type = "submit", disabled, className, children = "Submit", ...rest }, ref) {
  const q = React.useContext(QuestionnaireContext);
  if (q && q.total > 0 && q.step < q.total - 1) return null;
  const isDisabled = disabled || Boolean(q?.disabled);
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      data-fold-questionnaire-submit=""
      className={cn(
        "fold-questionnaire-nav inline-flex min-h-11 items-center justify-center border border-[var(--fold-accent)] bg-[var(--fold-accent)] px-4 text-sm font-medium text-[var(--fold-accent-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
