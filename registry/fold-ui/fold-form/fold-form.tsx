"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";

export type FoldFormValues = Record<string, string>;
export type FoldFormErrors = Record<string, string | undefined>;
export type FoldFieldValidator = (
  value: string,
  values: FoldFormValues,
) => string | undefined;

interface FieldRegistration {
  id: string;
  required?: boolean | string;
  validate?: FoldFieldValidator;
}

interface FoldFormContextValue {
  values: FoldFormValues;
  errors: FoldFormErrors;
  disabled: boolean;
  speed?: number;
  setFieldValue: (name: string, value: string) => void;
  setFieldError: (name: string, error: string | undefined) => void;
  clearErrors: () => void;
  registerField: (name: string, reg: FieldRegistration) => () => void;
}

interface FoldFormFieldContextValue {
  id: string;
  name: string;
  formItemId: string;
  formDescriptionId: string;
  formMessageId: string;
  hasDescription: boolean;
  setHasDescription: (present: boolean) => void;
  error?: string;
  required: boolean;
  disabled: boolean;
}

const FoldFormContext = React.createContext<FoldFormContextValue | null>(null);
const FoldFormFieldContext =
  React.createContext<FoldFormFieldContextValue | null>(null);

export function useFoldForm(): Omit<FoldFormContextValue, "registerField"> {
  const ctx = React.useContext(FoldFormContext);
  if (!ctx) {
    throw new Error("useFoldForm must be used inside FoldForm.");
  }
  return ctx;
}

export function useFoldFormField() {
  const ctx = React.useContext(FoldFormFieldContext);
  if (!ctx) {
    throw new Error("useFoldFormField must be used inside FoldFormField.");
  }
  return ctx;
}

function setRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(node);
  else (ref as React.MutableRefObject<T | null>).current = node;
}

export interface FoldFormProps
  extends Omit<React.ComponentPropsWithRef<"form">, "defaultValue"> {
  /** Controlled field values keyed by field name. */
  values?: FoldFormValues;
  /** Initial field values when uncontrolled. */
  defaultValues?: FoldFormValues;
  /** Fires whenever any registered field value changes. */
  onValuesChange?: (values: FoldFormValues) => void;
  /** Optional externally controlled error messages keyed by field name. */
  errors?: FoldFormErrors;
  /** Form-level validation run on submit after field-level validators. */
  validate?: (values: FoldFormValues) => FoldFormErrors;
  /** Fires on submit when every validator passes. Calls preventDefault(). */
  onValidSubmit?: (
    values: FoldFormValues,
    event: React.FormEvent<HTMLFormElement>,
  ) => void;
  /** Fires on submit when one or more fields fail validation. */
  onInvalidSubmit?: (
    errors: Record<string, string>,
    event: React.FormEvent<HTMLFormElement>,
  ) => void;
  /** Disables every field inside the form. */
  disabled?: boolean;
  /** Spring speed multiplier forwarded to composed FoldField slips. */
  speed?: number;
}

export interface FoldFormFieldRenderProps {
  id: string;
  name: string;
  value: string;
  onChange: (
    event: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => void;
  disabled: boolean;
  required: boolean | undefined;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
  error: string | undefined;
}

export interface FoldFormFieldProps {
  /** Field name matching the control's name attribute and values map key. */
  name: string;
  /** Optional explicit control id. */
  id?: string;
  /** When given with a render-function child, composes FoldField with its folding error slip. */
  label?: React.ReactNode;
  /** Optional helper hint forwarded to FoldField. */
  hint?: string;
  /** Marks the field required; pass a string for a custom error message. */
  required?: boolean | string;
  /** Field-level validator run on submit. */
  validate?: FoldFieldValidator;
  /** Progress value (0 to 1) or derivation function forwarded to FoldField. */
  progress?: number | ((value: string) => number);
  /** Spring speed multiplier for the FoldField slip. */
  speed?: number;
  /** Disables this field individually. */
  disabled?: boolean;
  /** Extra classes on FoldField when composing it. */
  className?: string;
  children:
    | React.ReactNode
    | ((field: FoldFormFieldRenderProps) => React.ReactNode);
}

export type FoldFormItemProps = React.ComponentPropsWithRef<"div">;
export type FoldFormLabelProps = React.ComponentPropsWithRef<"label">;
export type FoldFormControlProps = {
  children: React.ReactElement<Record<string, unknown>>;
  ref?: React.Ref<HTMLElement>;
};
export type FoldFormDescriptionProps = React.ComponentPropsWithRef<"p">;
export type FoldFormMessageProps = React.ComponentPropsWithRef<"p">;

/**
 * Native <form> that composes FoldField, validates fields on submit, unfolds
 * error slips beneath invalid controls, and focuses the first invalid input.
 */
export function FoldForm({
  values: controlledValues,
  defaultValues = {},
  onValuesChange,
  errors: controlledErrors,
  validate,
  onValidSubmit,
  onInvalidSubmit,
  disabled = false,
  speed,
  className,
  onSubmit,
  onReset,
  children,
  ref,
  ...props
}: FoldFormProps) {
  const isControlledValues = controlledValues !== undefined;
  const [uncontrolledValues, setUncontrolledValues] =
    React.useState<FoldFormValues>(() => ({ ...defaultValues }));
  const [internalErrors, setInternalErrors] = React.useState<FoldFormErrors>({});

  const values = isControlledValues ? controlledValues : uncontrolledValues;
  const errors = controlledErrors ?? internalErrors;

  const formRef = React.useRef<HTMLFormElement>(null);
  const fieldsRef = React.useRef<Map<string, FieldRegistration>>(new Map());
  const valuesRef = React.useRef(values);
  React.useLayoutEffect(() => {
    valuesRef.current = values;
  });

  React.useImperativeHandle(ref, () => formRef.current!, []);

  const registerField = React.useCallback(
    (name: string, reg: FieldRegistration) => {
      fieldsRef.current.set(name, reg);
      return () => {
        if (fieldsRef.current.get(name)?.id === reg.id) {
          fieldsRef.current.delete(name);
        }
      };
    },
    [],
  );

  const setFieldValue = React.useCallback(
    (name: string, value: string) => {
      const next = { ...valuesRef.current, [name]: value };
      valuesRef.current = next;
      if (!isControlledValues) {
        setUncontrolledValues(next);
      }
      onValuesChange?.(next);
      setInternalErrors((prev) => {
        if (!prev[name]) return prev;
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    },
    [isControlledValues, onValuesChange],
  );

  const setFieldError = React.useCallback(
    (name: string, error: string | undefined) => {
      setInternalErrors((prev) => ({ ...prev, [name]: error }));
    },
    [],
  );

  const clearErrors = React.useCallback(() => {
    setInternalErrors({});
  }, []);

  const handleSubmit = (
    event: Parameters<NonNullable<React.ComponentProps<"form">["onSubmit"]>>[0],
  ) => {
    const collected: FoldFormValues = { ...valuesRef.current };
    const formEl = formRef.current;
    if (formEl) {
      const FormDataCtor =
        formEl.ownerDocument?.defaultView?.FormData ??
        (typeof FormData !== "undefined" ? FormData : null);
      if (FormDataCtor) {
        try {
          const fd = new FormDataCtor(formEl);
          for (const [key, entry] of fd.entries()) {
            if (typeof entry === "string") {
              collected[key] = entry;
            }
          }
        } catch {
          // Fallback to tracked React values if FormData cannot read the element in this realm.
        }
      }
    }

    const nextErrors: Record<string, string> = {};
    for (const [name, reg] of fieldsRef.current.entries()) {
      const val = collected[name] ?? "";
      if (reg.required && val.trim().length === 0) {
        nextErrors[name] =
          typeof reg.required === "string"
            ? reg.required
            : "This field is required.";
        continue;
      }
      if (reg.validate) {
        const message = reg.validate(val, collected);
        if (message) nextErrors[name] = message;
      }
    }

    if (validate) {
      const formErrors = validate(collected);
      for (const [name, message] of Object.entries(formErrors)) {
        if (message && !nextErrors[name]) {
          nextErrors[name] = message;
        }
      }
    }

    const invalidNames = Object.keys(nextErrors);
    if (invalidNames.length > 0) {
      event.preventDefault();
      setInternalErrors(nextErrors);
      onInvalidSubmit?.(nextErrors, event);

      const firstName = invalidNames[0];
      if (firstName !== undefined) {
        const firstId = fieldsRef.current.get(firstName)?.id;
        const target =
          (firstId
            ? formEl?.ownerDocument.getElementById(firstId)
            : null) ??
          formEl?.querySelector<HTMLElement>(`[name="${firstName}"]`);
        target?.focus();
      }
      return;
    }

    setInternalErrors({});
    onSubmit?.(event);
    if (onValidSubmit && !event.defaultPrevented) {
      event.preventDefault();
      onValidSubmit(collected, event);
    }
  };

  const handleReset = (event: React.FormEvent<HTMLFormElement>) => {
    setInternalErrors({});
    if (!isControlledValues) {
      setUncontrolledValues({ ...defaultValues });
    }
    onReset?.(event);
  };

  const ctx = React.useMemo<FoldFormContextValue>(
    () => ({
      values,
      errors,
      disabled,
      speed,
      setFieldValue,
      setFieldError,
      clearErrors,
      registerField,
    }),
    [
      values,
      errors,
      disabled,
      speed,
      setFieldValue,
      setFieldError,
      clearErrors,
      registerField,
    ],
  );

  return (
    <FoldFormContext.Provider value={ctx}>
      <form
        ref={formRef}
        noValidate
        data-slot="form"
        data-fold-component="form"
        className={cn("fold-form", className)}
        onSubmit={handleSubmit}
        onReset={handleReset}
        {...props}
      >
        {children}
      </form>
    </FoldFormContext.Provider>
  );
}

export function FoldFormField({
  name,
  id: providedId,
  label,
  hint,
  required,
  validate,
  progress,
  speed,
  disabled: fieldDisabled,
  className,
  children,
}: FoldFormFieldProps) {
  const form = React.useContext(FoldFormContext);
  if (!form) {
    throw new Error("FoldFormField must be used inside FoldForm.");
  }

  const generatedId = React.useId();
  const id = providedId ?? generatedId;
  const [hasDescription, setHasDescription] = React.useState(false);

  const validateRef = React.useRef(validate);
  React.useLayoutEffect(() => {
    validateRef.current = validate;
  });

  React.useEffect(() => {
    return form.registerField(name, {
      id,
      required,
      validate: (value, all) => validateRef.current?.(value, all),
    });
  }, [form, name, id, required]);

  const value = form.values[name] ?? "";
  const error = form.errors[name];
  const disabled = Boolean(form.disabled || fieldDisabled);

  const handleChange = React.useCallback(
    (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      form.setFieldValue(name, event.target.value);
    },
    [form, name],
  );

  const fieldCtx = React.useMemo<FoldFormFieldContextValue>(
    () => ({
      id,
      name,
      formItemId: id,
      formDescriptionId: `${id}-description`,
      formMessageId: `${id}-message`,
      hasDescription,
      setHasDescription,
      error,
      required: Boolean(required),
      disabled,
    }),
    [id, name, hasDescription, error, required, disabled],
  );

  if (typeof children === "function") {
    if (label !== undefined) {
      const resolvedProgress =
        typeof progress === "function" ? progress(value) : progress;
      return (
        <FoldFormFieldContext.Provider value={fieldCtx}>
          <FoldField
            id={id}
            label={label}
            hint={hint}
            error={error}
            required={Boolean(required)}
            progress={resolvedProgress}
            speed={speed ?? form.speed}
            className={className}
          >
            {(aria) =>
              children({
                ...aria,
                name,
                value,
                onChange: handleChange,
                disabled,
                error,
              })
            }
          </FoldField>
        </FoldFormFieldContext.Provider>
      );
    }

    const describedBy = error ? `${id}-message` : undefined;
    return (
      <FoldFormFieldContext.Provider value={fieldCtx}>
        {children({
          id,
          name,
          value,
          onChange: handleChange,
          disabled,
          required: Boolean(required) || undefined,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy,
          error,
        })}
      </FoldFormFieldContext.Provider>
    );
  }

  return (
    <FoldFormFieldContext.Provider value={fieldCtx}>
      {children}
    </FoldFormFieldContext.Provider>
  );
}

export function FoldFormItem({
  className,
  ref,
  ...props
}: FoldFormItemProps) {
  return (
    <div
      ref={ref}
      data-slot="form-item"
      className={cn("fold-form-item", className)}
      {...props}
    />
  );
}

export function FoldFormLabel({
  className,
  children,
  ref,
  ...props
}: FoldFormLabelProps) {
  const { formItemId, error, required, disabled } = useFoldFormField();
  return (
    <label
      ref={ref}
      htmlFor={formItemId}
      data-slot="form-label"
      data-error={error ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-form-label", className)}
      {...props}
    >
      {children}
      {required ? (
        <span className="fold-form-required" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );
}

export function FoldFormControl({ children, ref }: FoldFormControlProps) {
  const form = useFoldForm();
  const {
    formItemId,
    formDescriptionId,
    formMessageId,
    hasDescription,
    name,
    error,
    required,
    disabled,
  } = useFoldFormField();

  const childProps = children.props as {
    id?: string;
    name?: string;
    value?: string;
    defaultValue?: string;
    disabled?: boolean;
    required?: boolean;
    "aria-describedby"?: string;
    onChange?: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => void;
    ref?: React.Ref<HTMLElement>;
  };

  const childRef = childProps.ref;
  const mergedRef = React.useCallback(
    (node: HTMLElement | null) => {
      setRef(ref, node);
      setRef(childRef, node);
    },
    [ref, childRef],
  );

  const describedBy =
    [
      childProps["aria-describedby"],
      hasDescription ? formDescriptionId : null,
      error ? formMessageId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  const hasControlledChildValue =
    childProps.value !== undefined || childProps.defaultValue !== undefined;

  return React.cloneElement(children, {
    id: childProps.id ?? formItemId,
    name: childProps.name ?? name,
    ...(hasControlledChildValue ? {} : { value: form.values[name] ?? "" }),
    disabled: childProps.disabled ?? disabled,
    required: childProps.required ?? (required || undefined),
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      childProps.onChange?.(event);
      if (event?.target && "value" in event.target) {
        form.setFieldValue(name, event.target.value);
      }
    },
    ref: mergedRef,
  });
}

export function FoldFormDescription({
  className,
  ref,
  ...props
}: FoldFormDescriptionProps) {
  const { formDescriptionId, setHasDescription } = useFoldFormField();
  React.useEffect(() => {
    setHasDescription(true);
    return () => setHasDescription(false);
  }, [setHasDescription]);

  return (
    <p
      ref={ref}
      id={formDescriptionId}
      data-slot="form-description"
      className={cn("fold-form-description", className)}
      {...props}
    />
  );
}

export function FoldFormMessage({
  className,
  children,
  ref,
  ...props
}: FoldFormMessageProps) {
  const { formMessageId, error } = useFoldFormField();
  const body = error ?? children;
  if (!body) return null;

  return (
    <p
      ref={ref}
      id={formMessageId}
      role="status"
      aria-live="polite"
      data-slot="form-message"
      className={cn("fold-form-message", className)}
      {...props}
    >
      {body}
    </p>
  );
}
