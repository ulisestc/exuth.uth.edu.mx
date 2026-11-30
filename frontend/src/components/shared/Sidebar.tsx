'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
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
  isDesktop: boolean;
  sidebarOpen: boolean;
  drawerOpen: boolean;
  menuButtonRef?: React.RefObject<HTMLButtonElement | null>;
  onCloseDrawer: () => void;
  onLogout: () => void;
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
  sidebarOpen,
  drawerOpen,
  menuButtonRef,
  onCloseDrawer,
  onLogout,
}) => {
  const groups = getSidebarGroups(user.rol);
  const params = new URLSearchParams(searchStr);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerNavRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onCloseDrawer);

  useEffect(() => {
    onCloseRef.current = onCloseDrawer;
  });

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

  const renderNavGroups = (onItemClick?: () => void) => (
    <>
      {groups.map((group) => (
        <div key={group.id}>
          <p className="px-3 pb-1.5 pt-1 text-fine font-bold uppercase tracking-wider text-ink-muted">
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
                      onItemClick?.();
                    }}
                    className={cn(
                      'press flex min-h-11 items-center gap-3 rounded-field px-3 py-2 text-caption transition-colors',
                      active
                        ? 'border-l-4 border-brand bg-primary-tint pl-2.5 font-bold text-ink'
                        : 'border-l-4 border-transparent pl-2.5 text-ink hover:bg-surface-hover',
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

                  {/* Segundo nivel de profundidad (máximo 2 niveles) */}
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
          <p className="px-3 pb-1.5 pt-1 text-fine font-bold uppercase tracking-wider text-ink-muted">
            Herramientas TI
          </p>
          <ul className="space-y-1">
            <li>
              <a
                href={`${API_ORIGIN}/admin/`}
                target="_blank"
                rel="noopener noreferrer"
                className="press flex min-h-11 items-center gap-3 rounded-field px-3 py-2 text-caption text-ink hover:bg-surface-hover"
              >
                <Database className="size-5 shrink-0 text-ink-muted" />
                <span className="flex-1 truncate">Django Admin</span>
                <ExternalLink className="size-3.5 text-ink-muted" aria-hidden />
              </a>
            </li>
            <li>
              <a
                href={`${API_ORIGIN}/api/v1/docs`}
                target="_blank"
                rel="noopener noreferrer"
                className="press flex min-h-11 items-center gap-3 rounded-field px-3 py-2 text-caption text-ink hover:bg-surface-hover"
              >
                <FileCode className="size-5 shrink-0 text-ink-muted" />
                <span className="flex-1 truncate">Documentación API</span>
                <ExternalLink className="size-3.5 text-ink-muted" aria-hidden />
              </a>
            </li>
          </ul>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* ── SIDEBAR LATERAL EN ESCRITORIO (≥ 1024px) — MOSTRAR / OCULTAR DESDE TOPBAR ── */}
      <aside
        hidden={!isDesktop || !sidebarOpen}
        aria-hidden={!isDesktop || !sidebarOpen}
        aria-label="Menú lateral del sistema"
        className={cn(
          isDesktop && sidebarOpen
            ? 'hidden lg:sticky lg:top-[var(--layout-topbar-height)] lg:flex lg:h-[calc(100vh-var(--layout-topbar-height))] lg:w-[var(--layout-sidebar-width)] lg:shrink-0 lg:flex-col border-r border-hairline bg-surface-soft'
            : 'hidden',
        )}
      >
        <nav
          id={drawerOpen ? undefined : 'sidebar-principal'}
          aria-label="Navegación principal"
          className="flex-1 overflow-y-auto px-2 py-3 space-y-4"
        >
          {renderNavGroups()}
        </nav>
      </aside>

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
                {renderNavGroups(onCloseDrawer)}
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
