"use client";
import {
  cloneElement,
  type ReactElement,
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <button
      type="button"
      className={`ui-button ${variant} ${className}`}
      {...props}
    />
  );
}
export function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`ui-badge ${tone}`}>{children}</span>;
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`ui-card ${className}`}>{children}</section>;
}
export function Money({
  amount,
  locale = "en",
}: {
  amount: number;
  locale?: string;
}) {
  if (!Number.isSafeInteger(amount))
    throw new Error("Money requires integer minor units");
  return (
    <bdi>
      {new Intl.NumberFormat(locale === "ar" ? "ar-AE" : "en-AE", {
        style: "currency",
        currency: "AED",
      }).format(amount / 100)}
    </bdi>
  );
}
export function EmptyState({
  title,
  children,
  icon,
}: {
  title: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="ui-empty">
      {icon}
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
export function Dialog({
  open,
  title,
  closeLabel,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current?.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby={titleId}
      onCancel={onClose}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            onClose();
        }
      }}
    >
      <header className="ui-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <Button
          variant="ghost"
          className="icon"
          aria-label={closeLabel}
          onClick={onClose}
        >
          ×
        </Button>
      </header>
      <div className="ui-dialog-body">{children}</div>
    </dialog>
  );
}
export function PriceBreakdown({
  subtotal,
  fee,
  locale = "en",
  labels,
}: {
  subtotal: number;
  fee: number;
  locale?: string;
  labels: { subtotal: string; fee: string; total: string };
}) {
  return (
    <dl className="ui-breakdown">
      <div>
        <dt>{labels.subtotal}</dt>
        <dd>
          <Money amount={subtotal} locale={locale} />
        </dd>
      </div>
      <div>
        <dt>{labels.fee}</dt>
        <dd>
          <Money amount={fee} locale={locale} />
        </dd>
      </div>
      <div className="total">
        <dt>{labels.total}</dt>
        <dd>
          <Money amount={subtotal + fee} locale={locale} />
        </dd>
      </div>
    </dl>
  );
}

export function Field({label,hint,children}:{label:string;hint?:string;children:ReactNode}) {
 const id=useId();
 return <div className="ui-field"><label htmlFor={id}>{label}</label>{cloneElement(children as ReactElement<{id?:string;'aria-describedby'?:string}>,{id,'aria-describedby':hint?`${id}-hint`:undefined})}{hint&&<small id={`${id}-hint`}>{hint}</small>}</div>
}
