'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ScrollTableProps {
  children: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}

/**
 * Contenedor accesible para tablas anchas:
 * - Mantiene overflow-x-auto local con barra horizontal visible (.uth-scroll-x).
 * - Muestra sombra/indicador en el borde cortado izquierdo o derecho cuando hay columnas fuera de vista.
 * - Evita que la tabla ensanche el documento a 320px, 768px, 1024px o 1280px.
 */
export const ScrollTable: React.FC<ScrollTableProps> = ({
  children,
  ariaLabel = 'Tabla desplazable horizontalmente',
  className,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const rafId = requestAnimationFrame(updateScrollState);
    const observer = new ResizeObserver(() => {
      updateScrollState();
    });
    observer.observe(el);
    if (el.firstElementChild) {
      observer.observe(el.firstElementChild);
    }
    window.addEventListener('resize', updateScrollState);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [updateScrollState]);

  const hasOverflow = canScrollLeft || canScrollRight;

  return (
    <div className={cn('min-w-0 w-full space-y-1.5', className)}>
      {hasOverflow && (
        <div className="flex items-center justify-end gap-1.5 text-fine text-ink-muted">
          <ArrowRightLeft className="size-3.5 shrink-0 text-primary" aria-hidden />
          <span>Desliza horizontalmente la tabla para ver todas las columnas y acciones</span>
        </div>
      )}

      <div className="relative min-w-0 w-full overflow-hidden rounded-card bg-canvas ring-1 ring-inset ring-border-card">
        {/* Indicador visual en borde izquierdo cortado */}
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 border-l-2 border-brand/50"
            style={{
              background:
                'linear-gradient(to right, color-mix(in srgb, var(--color-uth-black) 14%, transparent), transparent)',
            }}
          />
        )}

        {/* Indicador visual en borde derecho cortado */}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-7 border-r-2 border-brand/60"
            style={{
              background:
                'linear-gradient(to left, color-mix(in srgb, var(--color-uth-black) 15%, transparent), transparent)',
            }}
          />
        )}

        <div
          ref={scrollerRef}
          role="region"
          aria-label={ariaLabel}
          tabIndex={hasOverflow ? 0 : undefined}
          onScroll={updateScrollState}
          className="uth-scroll-x w-full max-w-full"
        >
          {children}
        </div>
      </div>
    </div>
  );
};
