'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Menu,
  ChevronDown,
  ChevronRight,
  LogOut,
  LayoutDashboard,
  ShieldCheck,
} from 'lucide-react';
import { UthLogo } from '../brand/UthLogo';
import type { AuthUser } from '@/lib/auth';
import { getRoleRedirectPath, getRoleDisplayName } from '@/lib/auth';
import { Button, ButtonLink, Dropdown, MenuItem } from '@/components/ui';
import type { OrientationMeta } from './navigation';

export interface TopbarProps {
  user: AuthUser | null;
  isAuthenticated: boolean;
  showSidebar: boolean;
  menuExpanded: boolean;
  menuButtonRef?: React.RefObject<HTMLButtonElement | null>;
  onToggleMenu: () => void;
  onLogout: () => void;
}

/**
 * Barra superior institucional UTH:
 * - Franja guinda de 64px como ÚNICO elemento sticky.
 * - Un único botón [☰ Menú] junto al recuadro blanco del logo en TODOS los tamaños:
 *   en ≥ 1024px muestra/oculta el sidebar fijo; en < 1024px abre/cierra el drawer.
 * - A 320px: recuadro blanco (11 + 200 + 11 = 222px) + margen (4px) + botón Menú (~74px)
 *   + margen derecho (6px) = ~306px, sin scroll horizontal.
 * - En < 640px el menú de usuario queda en la fila 2 (hace scroll con el contenido).
 */
export const Topbar: React.FC<TopbarProps> = ({
  user,
  isAuthenticated,
  showSidebar,
  menuExpanded,
  menuButtonRef,
  onToggleMenu,
  onLogout,
}) => {
  const fullName = user ? `${user.nombres} ${user.apellido_paterno}`.trim() : '';
  const roleLabel = user ? getRoleDisplayName(user.rol) : '';
  const portalHref = user ? getRoleRedirectPath(user.rol) : '/login';

  const renderUserMenuContent = (close: () => void) => {
    if (!user) return null;
    return (
      <>
        <div className="border-b border-divider px-3 py-2.5">
          <p className="truncate text-caption font-bold text-ink">{fullName}</p>
          <p className="truncate text-fine text-ink-muted">{user.email}</p>
          <span className="mt-1.5 inline-block rounded-utility bg-primary-tint px-2 py-0.5 text-fine font-bold text-primary">
            {roleLabel}
          </span>
        </div>

        <div className="py-1">
          <MenuItem href={portalHref} icon={LayoutDashboard} onClick={close}>
            Ir a mi portal
          </MenuItem>
          <MenuItem href="/aviso-privacidad" icon={ShieldCheck} onClick={close}>
            Aviso de privacidad
          </MenuItem>
        </div>

        <div className="border-t border-divider pt-1">
          <MenuItem
            tone="danger"
            icon={LogOut}
            onClick={() => {
              close();
              onLogout();
            }}
          >
            Cerrar sesión
          </MenuItem>
        </div>
      </>
    );
  };

  return (
    <>
      {/* ── FILA 1: FRANJA GUINDA STICKY (64px) ───────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-wine-hover bg-wine text-canvas">
        <div className="flex min-h-[var(--layout-topbar-height)] w-full items-center justify-between gap-1.5 pr-1.5 sm:gap-3 sm:pr-6 lg:pr-8">
          <div className="flex min-w-0 items-center self-stretch">
            {/* Recuadro blanco a ras superior/inferior (Manual p. 19) · 222px en móvil / 224px en ≥640px */}
            <Link
              href="/"
              aria-label="Ir al inicio — Bolsa de Trabajo UTH"
              className="flex shrink-0 items-center self-stretch bg-canvas px-[11px] py-[var(--logo-horizontal-clearspace)] focus-visible:-outline-offset-2 sm:px-[var(--logo-horizontal-clearspace)]"
            >
              <UthLogo variant="horizontal" />
            </Link>

            {/* Único botón unificado [☰ Menú] en TODOS los tamaños */}
            {showSidebar && (
              <button
                ref={menuButtonRef}
                type="button"
                onClick={onToggleMenu}
                aria-expanded={menuExpanded}
                aria-controls="sidebar-principal"
                className="press ml-1 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-field bg-wine-hover/70 px-2 py-2 text-caption font-bold text-canvas ring-1 ring-inset ring-canvas/35 hover:bg-wine-hover sm:ml-3 sm:min-h-11 sm:gap-2 sm:px-3.5"
              >
                <Menu className="size-4 shrink-0" aria-hidden />
                <span>Menú</span>
              </button>
            )}

            {/* Leyenda oficial en pantallas amplias */}
            <span className="ml-4 hidden truncate border-l border-canvas/25 pl-4 text-fine text-cream xl:inline-block">
              Bolsa de Trabajo · Organismo Público Descentralizado del Gobierno de Puebla
            </span>
          </div>

          {/* Sesión de usuario / Acceso en ≥ 640px */}
          <div className="hidden shrink-0 items-center gap-2.5 sm:flex">
            {isAuthenticated && user ? (
              <Dropdown
                align="right"
                trigger={({ toggle, open }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-expanded={open}
                    aria-haspopup="menu"
                    className="press flex min-h-11 items-center gap-2.5 rounded-field bg-wine-hover/70 px-3 py-1.5 text-left ring-1 ring-inset ring-canvas/30 hover:bg-wine-hover"
                  >
                    <div className="min-w-0">
                      <span className="block max-w-[180px] truncate text-caption font-bold leading-tight text-canvas md:max-w-[220px]">
                        {fullName}
                      </span>
                      <span className="block truncate text-fine leading-tight text-cream">
                        {roleLabel}
                      </span>
                    </div>
                    <ChevronDown
                      className={`size-4 shrink-0 text-cream transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                      aria-hidden
                    />
                  </button>
                )}
              >
                {renderUserMenuContent}
              </Dropdown>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="press inline-flex min-h-10 items-center rounded-field px-3.5 py-2 text-caption font-bold text-canvas hover:bg-wine-hover"
                >
                  Iniciar sesión
                </Link>
                <ButtonLink href="/registro" variant="primary" size="sm">
                  Crear cuenta
                </ButtonLink>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── FILA 2 EN MÓVIL (< 640px): MENÚ DE USUARIO / ACCESO (HACE SCROLL) ── */}
      <div className="flex min-h-12 w-full items-center justify-end gap-2 border-b border-hairline bg-surface-soft px-3 py-1.5 sm:hidden">
        {isAuthenticated && user ? (
          <Dropdown
            align="right"
            className="max-w-[calc(100vw-24px)]"
            trigger={({ toggle, open }) => (
              <button
                type="button"
                onClick={toggle}
                aria-expanded={open}
                aria-haspopup="menu"
                className="press flex min-h-10 max-w-full items-center gap-2 rounded-field bg-canvas px-3 py-1 text-left ring-1 ring-inset ring-border-strong hover:bg-surface-hover"
              >
                <div className="min-w-0">
                  <span className="block truncate text-fine font-bold leading-tight text-ink">
                    {fullName}
                  </span>
                  <span className="block truncate text-fine leading-tight text-ink-muted">
                    {roleLabel}
                  </span>
                </div>
                <ChevronDown
                  className={`size-3.5 shrink-0 text-ink-muted transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                  aria-hidden
                />
              </button>
            )}
          >
            {renderUserMenuContent}
          </Dropdown>
        ) : (
          <>
            <Link
              href="/login"
              className="press inline-flex min-h-10 items-center rounded-field px-3 py-2 text-caption font-bold text-ink hover:bg-surface-hover"
            >
              Iniciar sesión
            </Link>
            <ButtonLink href="/registro" variant="primary" size="sm">
              Crear cuenta
            </ButtonLink>
          </>
        )}
      </div>
    </>
  );
};

/**
 * Banda de orientación contextual (hace scroll con el contenido; NO es sticky):
 * - Breadcrumbs cuando existe jerarquía.
 * - Título de la página actual en tinta principal institucional.
 * - Descripción de una sola línea ("qué puedes hacer aquí").
 * - Acción primaria única (solo navegación o creación).
 */
export const OrientationBand: React.FC<{ meta: OrientationMeta }> = ({ meta }) => {
  const ActionIcon = meta.primaryAction?.icon;
  const [busyEvent, setBusyEvent] = useState<string | null>(null);

  useEffect(() => {
    const onBusy = (ev: Event) => {
      const detail = (ev as CustomEvent<{ eventName?: string; busy?: boolean }>).detail;
      if (!detail?.eventName) return;
      setBusyEvent(detail.busy ? detail.eventName : null);
    };
    window.addEventListener('uth-action-busy', onBusy);
    return () => window.removeEventListener('uth-action-busy', onBusy);
  }, []);

  const notifyUrlSync = () => {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    });
    setTimeout(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    }, 50);
  };

  return (
    <div
      role="region"
      aria-label="Orientación de la vista actual"
      className="border-b border-hairline bg-canvas"
    >
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="min-w-0 flex-1">
          {meta.breadcrumbs && meta.breadcrumbs.length > 0 && (
            <nav aria-label="Ruta de navegación" className="mb-1">
              <ol className="flex flex-wrap items-center gap-1 text-fine text-ink-muted">
                {meta.breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === meta.breadcrumbs!.length - 1;
                  return (
                    <li key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1">
                      {idx > 0 && (
                        <ChevronRight className="size-3.5 shrink-0 text-ink-muted" aria-hidden />
                      )}
                      {crumb.href && !isLast ? (
                        <Link
                          href={crumb.href}
                          onClick={notifyUrlSync}
                          className="font-bold text-primary hover:underline"
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span
                          aria-current={isLast ? 'page' : undefined}
                          className={isLast ? 'font-bold text-ink' : ''}
                        >
                          {crumb.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}

          <p className="truncate text-tagline font-bold text-ink">{meta.title}</p>
          <p className="mt-0.5 truncate text-caption text-ink-muted" title={meta.description}>
            {meta.description}
          </p>
        </div>

        {meta.primaryAction && (
          <div className="shrink-0">
            {meta.primaryAction.href ? (
              <ButtonLink
                href={meta.primaryAction.href}
                variant="primary"
                size="sm"
                onClick={notifyUrlSync}
                icon={ActionIcon ? <ActionIcon className="size-4" /> : undefined}
              >
                {meta.primaryAction.label}
              </ButtonLink>
            ) : meta.primaryAction.eventName ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={busyEvent === meta.primaryAction.eventName}
                onClick={() =>
                  window.dispatchEvent(new CustomEvent(meta.primaryAction!.eventName!))
                }
                icon={ActionIcon ? <ActionIcon className="size-4" /> : undefined}
              >
                {meta.primaryAction.label}
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

// Exportación de compatibilidad con nombre Navbar
export const Navbar = Topbar;
