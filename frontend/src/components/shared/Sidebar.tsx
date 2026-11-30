'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  X,
  LogOut,
  Database,
  FileCode,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AuthUser } from '@/lib/auth';
import { getRoleDisplayName } from '@/lib/auth';
import { getSidebarGroups } from './navigation';

interface SidebarProps {
  user: AuthUser;
  pathname: string;
  searchStr: string;
  isDesktop: boolean;
  sidebarCollapsed: boolean;
  drawerOpen: boolean;
  menuButtonRef?: React.RefObject<HTMLButtonElement | null>;
  onToggleCollapsed: () => void;
  onCloseDrawer: () => void;
  onLogout: () => void;
}

interface FloatingTooltipState {
  id: string;
  label: string;
  top: number;
  left: number;
}

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1').replace(
  /\/api\/v1\/?$/,
  '',
);

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  pathname,
  searchStr,
  isDesktop,
  sidebarCollapsed,
  drawerOpen,
  menuButtonRef,
  onToggleCollapsed,
  onCloseDrawer,
  onLogout,
}) => {
  const groups = getSidebarGroups(user.rol);
  const params = new URLSearchParams(searchStr);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerNavRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onCloseDrawer);

  const [tooltip, setTooltip] = useState<FloatingTooltipState | null>(null);

  useEffect(() => {
    onCloseRef.current = onCloseDrawer;
  });

  const showTooltip = (el: HTMLElement, id: string, label: string) => {
    if (!sidebarCollapsed || !isDesktop) return;
    const rect = el.getBoundingClientRect();
    setTooltip({
      id,
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideTooltip = () => {
    setTooltip(null);
  };

  const notifyUrlSync = () => {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    });
    setTimeout(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    }, 50);
  };

  // Trampa de foco, cierre con Escape, bloqueo de scroll de fondo y retorno de foco al botón Menú
  useEffect(() => {
    if (!drawerOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPaddingRight = document.body.style.paddingRight;
    const prevFocus = document.activeElement as HTMLElement | null;
    const menuTriggerEl = menuButtonRef?.current ?? prevFocus;

    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    // Bloquear únicamente body para que CSS 2.1 propague overflow:hidden al viewport real
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const getFocusableElements = (): HTMLElement[] => {
      const panel = drawerPanelRef.current;
      if (!panel) return [];
      return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
      );
    };

    const onWheel = (e: WheelEvent) => {
      const nav = drawerNavRef.current;
      const target = e.target as Node | null;
      if (!nav || !target || !nav.contains(target)) {
        e.preventDefault();
        return;
      }
      const atTop = nav.scrollTop <= 0 && e.deltaY < 0;
      const atBottom =
        Math.ceil(nav.scrollTop + nav.clientHeight) >= nav.scrollHeight && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const nav = drawerNavRef.current;
      const target = e.target as Node | null;
      if (!nav || !target || !nav.contains(target)) {
        e.preventDefault();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements();
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        const insideDrawer = Boolean(active && drawerPanelRef.current?.contains(active));

        if (e.shiftKey) {
          if (!insideDrawer || active === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!insideDrawer || active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.paddingRight = prevBodyPaddingRight;
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('touchmove', onTouchMove);

      if (menuTriggerEl?.isConnected) {
        menuTriggerEl.focus();
      }
    };
  }, [drawerOpen, menuButtonRef]);

  const renderNavGroups = (options: { collapsed: boolean; onItemClick?: () => void }) => {
    const { collapsed, onItemClick } = options;

    return (
      <>
        {groups.map((group, groupIdx) => (
          <div key={group.id}>
            {collapsed ? (
              groupIdx > 0 && (
                <hr className="mx-2 my-2 border-t border-divider" aria-hidden="true" />
              )
            ) : (
              <p className="px-3 pb-1.5 pt-1 text-fine font-bold uppercase tracking-wider text-ink-muted">
                {group.title}
              </p>
            )}

            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.isActive(pathname, params);
                const showChildren = Boolean(!collapsed && item.children && item.children.length > 0);
                const tipId = `tip-${item.id}`;

                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-label={collapsed ? item.label : undefined}
                      aria-describedby={collapsed && tooltip?.id === tipId ? tipId : undefined}
                      aria-current={active && !showChildren ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      onMouseEnter={(e) => {
                        if (collapsed) showTooltip(e.currentTarget, tipId, item.label);
                      }}
                      onMouseLeave={hideTooltip}
                      onFocus={(e) => {
                        if (collapsed) showTooltip(e.currentTarget, tipId, item.label);
                      }}
                      onBlur={hideTooltip}
                      onClick={() => {
                        hideTooltip();
                        notifyUrlSync();
                        onItemClick?.();
                      }}
                      className={cn(
                        'press flex min-h-11 items-center rounded-field py-2 text-caption transition-colors',
                        collapsed ? 'justify-center px-2' : 'gap-3 px-3',
                        active
                          ? collapsed
                            ? 'border-l-4 border-brand bg-primary-tint pr-2 pl-1 font-bold text-ink'
                            : 'border-l-4 border-brand bg-primary-tint pl-2.5 font-bold text-ink'
                          : collapsed
                            ? 'border-l-4 border-transparent pr-2 pl-1 text-ink hover:bg-surface-hover'
                            : 'border-l-4 border-transparent pl-2.5 text-ink hover:bg-surface-hover',
                      )}
                    >
                      <Icon
                        className={cn(
                          'size-5 shrink-0',
                          active ? 'text-primary' : 'text-ink-muted',
                        )}
                        aria-hidden
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>

                    {/* Nivel 2 (oculto en modo 72px; el ítem padre lleva a su vista principal) */}
                    {showChildren && item.children && (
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
                                  onItemClick?.();
                                }}
                                className={cn(
                                  'press flex min-h-10 items-center rounded-utility px-2.5 py-1.5 text-caption transition-colors',
                                  subActive
                                    ? 'border-l-2 border-brand bg-primary-tint font-bold text-ink'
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
              <hr className="mx-2 my-2 border-t border-divider" aria-hidden="true" />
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
                  aria-label={collapsed ? 'Django Admin' : undefined}
                  aria-describedby={
                    collapsed && tooltip?.id === 'tip-django' ? 'tip-django' : undefined
                  }
                  title={collapsed ? 'Django Admin' : undefined}
                  onMouseEnter={(e) => {
                    if (collapsed) showTooltip(e.currentTarget, 'tip-django', 'Django Admin');
                  }}
                  onMouseLeave={hideTooltip}
                  onFocus={(e) => {
                    if (collapsed) showTooltip(e.currentTarget, 'tip-django', 'Django Admin');
                  }}
                  onBlur={hideTooltip}
                  className={cn(
                    'press flex min-h-11 items-center rounded-field py-2 text-caption text-ink hover:bg-surface-hover',
                    collapsed ? 'justify-center px-2' : 'gap-3 px-3',
                  )}
                >
                  <Database className="size-5 shrink-0 text-ink-muted" aria-hidden />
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
                  aria-label={collapsed ? 'Documentación API' : undefined}
                  aria-describedby={
                    collapsed && tooltip?.id === 'tip-docs' ? 'tip-docs' : undefined
                  }
                  title={collapsed ? 'Documentación API' : undefined}
                  onMouseEnter={(e) => {
                    if (collapsed) showTooltip(e.currentTarget, 'tip-docs', 'Documentación API');
                  }}
                  onMouseLeave={hideTooltip}
                  onFocus={(e) => {
                    if (collapsed) showTooltip(e.currentTarget, 'tip-docs', 'Documentación API');
                  }}
                  onBlur={hideTooltip}
                  className={cn(
                    'press flex min-h-11 items-center rounded-field py-2 text-caption text-ink hover:bg-surface-hover',
                    collapsed ? 'justify-center px-2' : 'gap-3 px-3',
                  )}
                >
                  <FileCode className="size-5 shrink-0 text-ink-muted" aria-hidden />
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
      </>
    );
  };

  return (
    <>
      {/* ── SIDEBAR LATERAL EN ESCRITORIO (≥ 1024px) · 264px ↔ 72px SOLO ÍCONOS ── */}
      <aside
        aria-label="Menú lateral del sistema"
        className={cn(
          'hidden lg:sticky lg:top-[var(--layout-topbar-height)] lg:flex lg:h-[calc(100vh-var(--layout-topbar-height))] lg:shrink-0 lg:flex-col border-r border-hairline bg-surface-soft transition-[width] duration-200',
          sidebarCollapsed
            ? 'lg:w-[var(--layout-sidebar-collapsed-width)]'
            : 'lg:w-[var(--layout-sidebar-width)]',
        )}
      >
        <nav
          id={drawerOpen ? undefined : 'sidebar-principal'}
          aria-label="Navegación principal"
          onScroll={hideTooltip}
          className={cn(
            'flex-1 overflow-y-auto px-2 py-3',
            sidebarCollapsed ? 'space-y-1' : 'space-y-4',
          )}
        >
          {renderNavGroups({ collapsed: sidebarCollapsed })}
        </nav>

        {/* Pie fijo siempre visible sin scroll: Contraer / Expandir menú */}
        <div className="shrink-0 border-t border-hairline bg-surface-soft p-2">
          <button
            type="button"
            onClick={() => {
              hideTooltip();
              onToggleCollapsed();
            }}
            aria-expanded={!sidebarCollapsed}
            aria-controls="sidebar-principal"
            aria-label={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
            aria-describedby={
              sidebarCollapsed && tooltip?.id === 'tip-toggle-sidebar'
                ? 'tip-toggle-sidebar'
                : undefined
            }
            title={sidebarCollapsed ? 'Expandir menú' : undefined}
            onMouseEnter={(e) => {
              if (sidebarCollapsed) {
                showTooltip(e.currentTarget, 'tip-toggle-sidebar', 'Expandir menú');
              }
            }}
            onMouseLeave={hideTooltip}
            onFocus={(e) => {
              if (sidebarCollapsed) {
                showTooltip(e.currentTarget, 'tip-toggle-sidebar', 'Expandir menú');
              }
            }}
            onBlur={hideTooltip}
            className={cn(
              'press flex min-h-11 w-full items-center rounded-field py-2 text-caption font-bold text-ink transition-colors hover:bg-surface-hover',
              sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3',
            )}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-5 shrink-0 text-ink-muted" aria-hidden />
            ) : (
              <>
                <PanelLeftClose className="size-5 shrink-0 text-ink-muted" aria-hidden />
                <span className="truncate">Contraer menú</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Tooltip flotante institucional para modo colapsado de 72px (sin recorte por overflow) */}
      {isDesktop &&
        sidebarCollapsed &&
        tooltip &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={tooltip.id}
            role="tooltip"
            style={{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }}
            className="pointer-events-none fixed z-[110] -translate-y-1/2 rounded-utility bg-ink px-2.5 py-1.5 text-caption font-bold whitespace-nowrap text-canvas shadow-overlay"
          >
            {tooltip.label}
          </div>,
          document.body,
        )}

      {/* ── DRAWER LATERAL EN PANTALLAS < 1024px ─────────────────────────────── */}
      {drawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex lg:hidden">
            <div
              className="fixed inset-0 bg-void/50 animate-fade-in"
              onClick={onCloseDrawer}
              aria-hidden="true"
            />
            <div
              ref={drawerPanelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menú de navegación principal"
              className="relative z-10 flex h-full w-[min(86vw,300px)] max-w-full flex-col bg-canvas shadow-overlay ring-1 ring-hairline"
            >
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

              <nav
                ref={drawerNavRef}
                id="sidebar-principal"
                aria-label="Navegación móvil"
                className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-4"
              >
                {renderNavGroups({ collapsed: false, onItemClick: onCloseDrawer })}
              </nav>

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
