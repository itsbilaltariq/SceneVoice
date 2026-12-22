"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export function cx(...classes) {
  return classes.filter(Boolean).join(" ");
}

/** Secondary action with icon, label and optional shortcut hint. Min 48 px target. */
export function ToolButton({ icon: Icon, label, shortcut, onClick, active, disabled, tone = "default", className, ...rest }) {
  const tones = {
    default: active
      ? "border-accent bg-accent-soft text-fg"
      : "border-line bg-surface-2 text-fg hover:border-line-strong hover:bg-surface-3",
    danger: "border-line bg-surface-2 text-fg hover:border-danger hover:bg-danger-soft",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "group relative inline-flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-2 text-left font-semibold transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-45",
        tones[tone],
        className
      )}
      {...rest}
    >
      <span
        className={cx(
          "grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors",
          active ? "bg-accent text-accent-ink" : tone === "danger" ? "bg-danger-soft text-danger" : "bg-surface-3 text-fg-2 group-hover:text-fg"
        )}
      >
        <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
      {shortcut && (
        <span aria-hidden="true" className="kbd hidden shrink-0 sm:inline-flex">
          {shortcut}
        </span>
      )}
    </button>
  );
}

export function IconButton({ icon: Icon, label, onClick, className, active, ...rest }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-12 w-12 shrink-0 place-items-center rounded-2xl border transition-colors",
        active ? "border-accent bg-accent-soft text-fg" : "border-line bg-surface-2 text-fg-2 hover:border-line-strong hover:text-fg",
        className
      )}
      {...rest}
    >
      <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2.2} />
    </button>
  );
}

/** Radio-group style segmented control (arrow keys move the selection). */
export function Segmented({ label, value, options, onChange, size = "md", className }) {
  const refs = useRef([]);
  const onKeyDown = (event, index) => {
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cx("flex gap-1 rounded-2xl border border-line bg-surface-2 p-1", className)}>
      {options.map((option, index) => {
        const selected = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            ref={(node) => (refs.current[index] = node)}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cx(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-xl font-semibold transition-colors",
              size === "sm" ? "min-h-10 px-3 text-sm" : "min-h-12 px-4",
              selected ? "bg-fg text-bg shadow-sm" : "text-fg-2 hover:bg-surface-3 hover:text-fg"
            )}
          >
            {Icon && <Icon aria-hidden="true" className="h-[1.1em] w-[1.1em]" strokeWidth={2.2} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({ checked, onChange, label, description }) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block font-semibold text-fg">
          {label}
        </label>
        {description && (
          <p id={`${id}-d`} className="text-sm text-fg-3">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-d` : undefined}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors",
          checked ? "border-accent bg-accent" : "border-line-strong bg-surface-3"
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "inline-block h-6 w-6 rounded-full shadow transition-transform",
            checked ? "translate-x-6 bg-accent-ink" : "translate-x-0.5 bg-fg-2"
          )}
        />
      </button>
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }) {
  const tones = {
    neutral: "border-line bg-surface-2 text-fg-2",
    accent: "border-transparent bg-accent-soft text-accent",
    iris: "border-transparent bg-iris-soft text-iris",
    amber: "border-transparent bg-amber-soft text-amber",
    danger: "border-transparent bg-danger-soft text-danger",
    ok: "border-transparent bg-ok-soft text-ok",
  };
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-semibold", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Dot({ tone = "ok", pulse }) {
  const colors = { ok: "bg-ok", warn: "bg-amber", danger: "bg-danger", idle: "bg-fg-3", accent: "bg-accent" };
  return (
    <span aria-hidden="true" className="relative inline-flex h-2.5 w-2.5">
      {pulse && <span className={cx("absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping", colors[tone])} />}
      <span className={cx("relative inline-flex h-2.5 w-2.5 rounded-full", colors[tone])} />
    </span>
  );
}

/** Accessible modal built on the native <dialog> element (focus trap + Escape for free). */
export function Modal({ open, onClose, title, description, icon: Icon, children, footer, wide }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={cx(
        "m-auto max-h-[min(88dvh,900px)] w-[calc(100%-1.5rem)] overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-2xl",
        wide ? "max-w-3xl" : "max-w-xl"
      )}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-start gap-4 border-b border-line px-6 py-5">
            {Icon && (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
                <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2.2} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-xl font-bold leading-tight text-fg">
                {title}
              </h2>
              {description && <p className="mt-1 text-fg-3">{description}</p>}
            </div>
            <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2 -mt-1" />
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

export function PrimaryButton({ children, className, ...rest }) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent px-5 font-bold text-accent-ink transition-colors hover:bg-accent-hover",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, className, ...rest }) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface-2 px-5 font-semibold text-fg transition-colors hover:border-line-strong hover:bg-surface-3",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function SectionTitle({ icon: Icon, children, id, aside }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="flex items-center gap-2.5 text-sm font-bold uppercase tracking-[0.12em] text-fg-3">
        {Icon && <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2.4} />}
        {children}
      </h2>
      {aside}
    </div>
  );
}
