import React from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Botón del sistema (DESIGN.md §7.2).
 * primary = la acción principal de la vista (una por vista).
 */
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'utility'
  | 'dark'
  | 'wine'
  | 'pearl'
  | 'destructive'
  | 'danger'
  | 'on-dark'
  | 'secondary-on-dark';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'press inline-flex items-center justify-center gap-2 whitespace-nowrap select-none cursor-pointer ' +
  'disabled:opacity-45 disabled:pointer-events-none aria-disabled:opacity-45 aria-disabled:pointer-events-none';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-ink font-bold hover:bg-brand-hover rounded-field',
  secondary: 'bg-canvas text-ink font-bold ring-1 ring-inset ring-border-strong hover:bg-surface-soft rounded-field',
  ghost: 'bg-transparent text-primary font-bold hover:bg-surface-soft rounded-field',
  utility: 'bg-ink text-canvas font-bold hover:bg-tile-2 rounded-utility',
  dark: 'bg-ink text-canvas font-bold hover:bg-tile-2 rounded-field',
  wine: 'bg-wine text-canvas font-bold hover:bg-wine-hover rounded-field',
  pearl: 'bg-pearl text-ink font-normal ring-1 ring-inset ring-hairline hover:bg-surface-soft rounded-field',
  destructive: 'bg-danger text-canvas font-bold hover:bg-danger-hover rounded-field',
  danger: 'bg-danger text-canvas font-bold hover:bg-danger-hover rounded-field',
  'on-dark': 'bg-canvas text-ink font-bold hover:bg-cream rounded-field',
  'secondary-on-dark': 'bg-transparent text-canvas font-bold ring-1 ring-inset ring-canvas/50 hover:bg-canvas/10 rounded-field',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3.5 py-2 text-caption',
  md: 'min-h-11 px-5 py-2.5 text-body',
  lg: 'min-h-12 px-6 py-3 text-body',
};

// Escala compacta respetando siempre área táctil ≥ 40px.
const utilitySizes: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3 py-2 text-caption',
  md: 'min-h-10 px-4 py-2 text-caption',
  lg: 'min-h-11 px-5 py-2.5 text-caption',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  const sizeMap = variant === 'utility' || variant === 'pearl' ? utilitySizes : sizes;
  return cn(base, variants[variant], sizeMap[size], fullWidth && 'w-full', className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  /** Icono a la izquierda (componente lucide ya instanciado) */
  icon?: React.ReactNode;
  leftIcon?: React.ReactNode;
  /** Icono a la derecha */
  iconRight?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant,
    size,
    fullWidth,
    loading,
    icon,
    leftIcon,
    iconRight,
    rightIcon,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  const leading = icon ?? leftIcon;
  const trailing = iconRight ?? rightIcon;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : leading}
      {children}
      {!loading && trailing}
    </button>
  );
});

export interface ButtonLinkProps extends Omit<React.ComponentProps<typeof Link>, 'className'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  className?: string;
}

export function ButtonLink({
  variant,
  size,
  fullWidth,
  icon,
  iconRight,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, fullWidth, className })} {...rest}>
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}

/** Enlace de texto verde (text-link / text-link-on-dark). */
export function TextLink({
  className,
  onDark,
  ...rest
}: React.ComponentProps<typeof Link> & { onDark?: boolean }) {
  return (
    <Link
      className={cn(
        'inline-flex items-center gap-1 underline-offset-4 hover:underline',
        onDark ? 'text-brand' : 'text-primary',
        className,
      )}
      {...rest}
    />
  );
}

/** Botón de icono accesible, mínimo 44×44px con tooltip y aria-label obligatorios. */
export const IconButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'chip' | 'plain' | 'on-dark' }
>(function IconButton({ label, tone = 'plain', className, children, type = 'button', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'press inline-flex size-11 shrink-0 items-center justify-center rounded-field',
        tone === 'chip' && 'bg-cream/65 text-ink hover:bg-cream',
        tone === 'plain' && 'text-ink-muted hover:bg-surface-soft hover:text-ink',
        tone === 'on-dark' && 'text-canvas hover:bg-canvas/15',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
