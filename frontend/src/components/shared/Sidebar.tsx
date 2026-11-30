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
  sidebarOpen: boolean;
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
  sidebarOpen,
  drawerOpen,
  onCloseDrawer,
  onLogout,
}) => {
  const groups = getSidebarGroups(user.rol);
  const params = new URLSearchParams(searchStr);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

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
      {sidebarOpen && (
        <aside
          aria-label="Menú lateral del sistema"
          className="hidden lg:sticky lg:top-[var(--layout-topbar-height)] lg:flex lg:h-[calc(100vh-var(--layout-topbar-height))] lg:w-[var(--layout-sidebar-width)] lg:shrink-0 lg:flex-col border-r border-hairline bg-surface-soft"
        >
          <nav
            id={drawerOpen ? undefined : 'sidebar-principal'}
            aria-label="Navegación principal"
            className="flex-1 overflow-y-auto px-2 py-3 space-y-4"
          >
            {renderNavGroups()}
          </nav>
        </aside>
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
                id="sidebar-principal"
                aria-label="Navegación móvil"
                className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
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
