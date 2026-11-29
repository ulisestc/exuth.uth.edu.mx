'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  PanelLeftClose,
  PanelLeftOpen,
  X,
  LogOut,
  Database,
  FileCode,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AuthUser } from '@/lib/auth';
import { getRoleDisplayName } from '@/lib/auth';
import { getSidebarGroups } from './navigation';

interface SidebarProps {
  user: AuthUser;
  pathname: string;
  searchStr: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  onLogout: () => void;
}

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1').replace(
  /\/api\/v1\/?$/,
  '',
);

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  pathname,
  searchStr,
  collapsed,
  onToggleCollapse,
  drawerOpen,
  onCloseDrawer,
  onLogout,
}) => {
  const groups = getSidebarGroups(user.rol);
  const params = new URLSearchParams(searchStr);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Tooltip accesible flotante cuando el sidebar de escritorio está colapsado
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);

  const notifyUrlSync = () => {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    });
    setTimeout(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    }, 50);
  };

  // Manejo de foco y tecla Escape para el Drawer móvil (< 1024px)
  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => closeBtnRef.current?.focus());

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseDrawer();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [drawerOpen, onCloseDrawer]);

  const showCollapsedTooltip = (label: string, el: HTMLElement) => {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  };

  return (
    <>
      {/* ── SIDEBAR FIJO EN ESCRITORIO (≥ 1024px) — NUNCA MUESTRA FRAGMENTOS DEL LOGO ── */}
      <aside
        aria-label="Menú lateral del sistema"
        className={cn(
          'hidden lg:flex lg:flex-col lg:shrink-0 border-r border-hairline bg-surface-soft',
          'lg:sticky lg:top-[var(--layout-topbar-height)] lg:h-[calc(100vh-var(--layout-topbar-height))]',
          'transition-[width] duration-150',
          collapsed
            ? 'lg:w-[var(--layout-sidebar-collapsed-width)]'
            : 'lg:w-[var(--layout-sidebar-width)]',
        )}
      >
        <nav
          id="sidebar-navegacion"
          aria-label="Navegación principal"
          className="flex-1 overflow-y-auto py-3 px-2 space-y-4"
        >
          {groups.map((group, groupIdx) => (
            <div key={group.id}>
              {collapsed ? (
                groupIdx > 0 && <hr className="my-2 mx-2 border-hairline" />
              ) : (
                <p className="px-3 pb-1.5 pt-1 text-fine font-bold uppercase tracking-wider text-ink-muted">
                  {group.title}
                </p>
              )}

              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.isActive(pathname, params);
                  const hasChildren = Boolean(item.children && item.children.length > 0);

                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        aria-current={active && !hasChildren ? 'page' : undefined}
                        aria-label={collapsed ? item.label : undefined}
                        title={collapsed ? item.label : undefined}
                        onClick={notifyUrlSync}
                        onMouseEnter={(e) => showCollapsedTooltip(item.label, e.currentTarget)}
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => showCollapsedTooltip(item.label, e.currentTarget)}
                        onBlur={() => setTooltip(null)}
                        className={cn(
                          'press flex min-h-11 items-center rounded-field text-caption transition-colors',
                          collapsed ? 'justify-center px-2' : 'gap-3 px-3 py-2',
                          active
                            ? collapsed
                              ? 'bg-primary-tint font-bold text-ink ring-2 ring-inset ring-brand'
                              : 'border-l-4 border-brand bg-primary-tint pl-2.5 font-bold text-ink'
                            : collapsed
                              ? 'text-ink hover:bg-surface-hover'
                              : 'border-l-4 border-transparent pl-2.5 text-ink hover:bg-surface-hover',
                        )}
                      >
                        <Icon
                          className={cn(
                            'size-5 shrink-0',
                            active ? 'text-primary' : 'text-ink-muted',
                          )}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>

                      {/* Segundo nivel de profundidad (máximo 2 niveles) */}
                      {!collapsed && hasChildren && item.children && (
                        <ul className="mt-1 ml-5 space-y-0.5 border-l border-border-strong pl-3">
                          {item.children.map((sub) => {
                            const subActive = sub.isActive(pathname, params);
                            return (
                              <li key={sub.id}>
                                <Link
                                  href={sub.href}
                                  aria-current={subActive ? 'page' : undefined}
                                  onClick={notifyUrlSync}
                                  className={cn(
                                    'press flex min-h-10 items-center rounded-utility px-2.5 py-1.5 text-caption transition-colors',
                                    subActive
                                      ? 'bg-primary-tint font-bold text-ink border-l-2 border-brand'
                                      : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
                                  )}
                                >
                                  <span className="truncate">{sub.label}</span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {/* Enlaces técnicos exclusivos para Soporte TI */}
          {user.rol === 'soporte_ti' && (
            <div>
              {collapsed ? (
                <hr className="my-2 mx-2 border-hairline" />
              ) : (
                <p className="px-3 pb-1.5 pt-1 text-fine font-bold uppercase tracking-wider text-ink-muted">
                  Herramientas TI
                </p>
              )}
              <ul className="space-y-1">
                <li>
                  <a
                    href={`${API_ORIGIN}/admin/`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={collapsed ? 'Django Admin (abre en pestaña nueva)' : undefined}
                    title={collapsed ? 'Django Admin' : undefined}
                    onMouseEnter={(e) => showCollapsedTooltip('Django Admin', e.currentTarget)}
                    onMouseLeave={() => setTooltip(null)}
                    onFocus={(e) => showCollapsedTooltip('Django Admin', e.currentTarget)}
                    onBlur={() => setTooltip(null)}
                    className={cn(
                      'press flex min-h-11 items-center rounded-field text-caption text-ink hover:bg-surface-hover',
                      collapsed ? 'justify-center px-2' : 'gap-3 px-3 py-2',
                    )}
                  >
                    <Database className="size-5 shrink-0 text-ink-muted" />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate">Django Admin</span>
                        <ExternalLink className="size-3.5 text-ink-muted" aria-hidden />
                      </>
                    )}
                  </a>
                </li>
                <li>
                  <a
                    href={`${API_ORIGIN}/api/v1/docs`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={collapsed ? 'Documentación API (abre en pestaña nueva)' : undefined}
                    title={collapsed ? 'Documentación API' : undefined}
                    onMouseEnter={(e) => showCollapsedTooltip('Documentación API', e.currentTarget)}
                    onMouseLeave={() => setTooltip(null)}
                    onFocus={(e) => showCollapsedTooltip('Documentación API', e.currentTarget)}
                    onBlur={() => setTooltip(null)}
                    className={cn(
                      'press flex min-h-11 items-center rounded-field text-caption text-ink hover:bg-surface-hover',
                      collapsed ? 'justify-center px-2' : 'gap-3 px-3 py-2',
                    )}
                  >
                    <FileCode className="size-5 shrink-0 text-ink-muted" />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate">Documentación API</span>
                        <ExternalLink className="size-3.5 text-ink-muted" aria-hidden />
                      </>
                    )}
                  </a>
                </li>
              </ul>
            </div>
          )}
        </nav>

        {/* Control inferior para colapsar / expandir el sidebar */}
        <div className="border-t border-hairline p-2">
          <button
            type="button"
            onClick={() => {
              setTooltip(null);
              onToggleCollapse();
            }}
            aria-expanded={!collapsed}
            aria-controls="sidebar-navegacion"
            aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            title={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            onMouseEnter={(e) =>
              showCollapsedTooltip('Expandir menú lateral', e.currentTarget)
            }
            onMouseLeave={() => setTooltip(null)}
            onFocus={(e) =>
              showCollapsedTooltip('Expandir menú lateral', e.currentTarget)
            }
            onBlur={() => setTooltip(null)}
            className={cn(
              'press flex min-h-11 w-full items-center rounded-field text-caption font-bold text-ink-muted hover:bg-surface-hover hover:text-ink',
              collapsed ? 'justify-center px-2' : 'gap-3 px-3 py-2',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-5 shrink-0" aria-hidden />
            ) : (
              <>
                <PanelLeftClose className="size-5 shrink-0" aria-hidden />
                <span>Contraer menú</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Tooltip accesible flotante para modo solo íconos */}
      {collapsed && tooltip && (
        <div
          role="tooltip"
          style={{
            top: `${tooltip.top}px`,
            left: 'calc(var(--layout-sidebar-collapsed-width) + 8px)',
          }}
          className="pointer-events-none fixed z-[90] hidden -translate-y-1/2 rounded-utility bg-ink px-2.5 py-1.5 text-fine font-bold text-canvas shadow-overlay lg:block"
        >
          {tooltip.label}
        </div>
      )}

      {/* ── DRAWER LATERAL EN PANTALLAS < 1024px ─────────────────────────────── */}
      {drawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex lg:hidden">
            <div
              className="fixed inset-0 bg-void/50 animate-fade-in"
              onClick={onCloseDrawer}
              aria-hidden
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Menú de navegación principal"
              className="relative z-10 flex h-full w-[min(86vw,300px)] max-w-full flex-col bg-canvas shadow-overlay ring-1 ring-hairline"
            >
              {/* Cabecera del Drawer */}
              <div className="flex items-center justify-between gap-2 border-b border-hairline bg-surface-soft px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-caption font-bold text-ink">
                    {user.nombres} {user.apellido_paterno}
                  </p>
                  <p className="truncate text-fine text-ink-muted">
                    {getRoleDisplayName(user.rol)}
                  </p>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Cerrar menú"
                  title="Cerrar menú"
                  className="press inline-flex size-11 shrink-0 items-center justify-center rounded-field bg-canvas text-ink ring-1 ring-inset ring-border-strong hover:bg-surface-hover"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              {/* Opciones agrupadas */}
              <nav
                aria-label="Navegación móvil"
                className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
              >
                {groups.map((group) => (
                  <div key={group.id}>
                    <p className="px-2.5 pb-1.5 pt-1 text-fine font-bold uppercase tracking-wider text-ink-muted">
                      {group.title}
                    </p>
                    <ul className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = item.isActive(pathname, params);
                        const hasChildren = Boolean(item.children && item.children.length > 0);
                        return (
                          <li key={item.id}>
                            <Link
                              href={item.href}
                              aria-current={active && !hasChildren ? 'page' : undefined}
                              onClick={() => {
                                notifyUrlSync();
                                onCloseDrawer();
                              }}
                              className={cn(
                                'press flex min-h-11 items-center gap-3 rounded-field px-3 py-2 text-caption transition-colors',
                                active
                                  ? 'border-l-4 border-brand bg-primary-tint pl-2.5 font-bold text-ink'
                                  : 'border-l-4 border-transparent pl-2.5 text-ink hover:bg-surface-soft',
                              )}
                            >
                              <Icon
                                className={cn(
                                  'size-5 shrink-0',
                                  active ? 'text-primary' : 'text-ink-muted',
                                )}
                              />
                              <span className="truncate">{item.label}</span>
                            </Link>

                            {hasChildren && item.children && (
                              <ul className="mt-1 ml-5 space-y-0.5 border-l border-border-strong pl-3">
                                {item.children.map((sub) => {
                                  const subActive = sub.isActive(pathname, params);
                                  return (
                                    <li key={sub.id}>
                                      <Link
                                        href={sub.href}
                                        aria-current={subActive ? 'page' : undefined}
                                        onClick={() => {
                                          notifyUrlSync();
                                          onCloseDrawer();
                                        }}
                                        className={cn(
                                          'press flex min-h-10 items-center rounded-utility px-2.5 py-1.5 text-caption transition-colors',
                                          subActive
                                            ? 'border-l-2 border-brand bg-primary-tint font-bold text-ink'
                                            : 'text-ink-muted hover:bg-surface-soft hover:text-ink',
                                        )}
                                      >
                                        <span className="truncate">{sub.label}</span>
                                      </Link>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>

              {/* Cerrar sesión */}
              <div className="border-t border-hairline p-3">
                <button
                  type="button"
                  onClick={() => {
                    onCloseDrawer();
                    onLogout();
                  }}
                  className="press flex min-h-11 w-full items-center justify-center gap-2 rounded-field px-3 py-2 text-caption font-bold text-danger ring-1 ring-inset ring-danger/30 hover:bg-danger-tint"
                >
                  <LogOut className="size-4 shrink-0" aria-hidden />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
