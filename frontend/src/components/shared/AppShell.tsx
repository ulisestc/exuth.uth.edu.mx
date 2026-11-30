'use client';

import React, { useRef, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Topbar, OrientationBand } from './Navbar';
import { Sidebar } from './Sidebar';
import { Footer } from './Footer';
import { getOrientationMeta, isAuthStandaloneRoute } from './navigation';

const SIDEBAR_COLLAPSED_KEY = 'uth_sidebar_collapsed';
const SIDEBAR_SYNC_EVENT = 'uth-sidebar-sync';

// Respaldo en memoria para que contraer/expandir funcione incluso sin localStorage
let memorySidebarCollapsed = false;
let sidebarStorageHydrated = false;

function readSidebarCollapsedPref(): boolean {
  if (typeof window === 'undefined') return false;
  if (!sidebarStorageHydrated) {
    sidebarStorageHydrated = true;
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === '1') memorySidebarCollapsed = true;
      else if (saved === '0') memorySidebarCollapsed = false;
    } catch {
      // Funciona con memorySidebarCollapsed si localStorage está bloqueado
    }
  }
  return memorySidebarCollapsed;
}

function subscribeSidebarPref(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === SIDEBAR_COLLAPSED_KEY) {
      if (e.newValue === '1') memorySidebarCollapsed = true;
      else if (e.newValue === '0') memorySidebarCollapsed = false;
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(SIDEBAR_SYNC_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(SIDEBAR_SYNC_EVENT, callback);
  };
}

function subscribeDesktopMedia(callback: () => void) {
  const mql = window.matchMedia('(min-width: 1024px)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getDesktopSnapshot(): boolean {
  return window.matchMedia('(min-width: 1024px)').matches;
}

function subscribeUrlSearch(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener('uth-url-sync', callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener('uth-url-sync', callback);
  };
}

function getUrlSearchSnapshot(): string {
  return window.location.search || '';
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  // Regla estricta: el AppShell lee rol y nombre SOLO de AuthContext, sin llamadas nuevas a la API.
  const { user, isAuthenticated, logout } = useAuth();

  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebarPref,
    readSidebarCollapsedPref,
    () => false,
  );

  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopSnapshot,
    () => true,
  );

  const searchStr = useSyncExternalStore(
    subscribeUrlSearch,
    getUrlSearchSnapshot,
    () => '',
  );

  // El drawer móvil (< 1024px) se asocia a la ruta activa para cerrarse automáticamente al navegar
  const routeKey = `${pathname}${searchStr}`;
  const [openDrawerRouteKey, setOpenDrawerRouteKey] = useState<string | null>(null);
  const drawerOpen = !isDesktop && openDrawerRouteKey === routeKey;
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const handleToggleSidebarCollapsed = () => {
    const next = !readSidebarCollapsedPref();
    memorySidebarCollapsed = next;
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Ignorar fallo de localStorage; memorySidebarCollapsed mantiene el estado
    }
    window.dispatchEvent(new Event(SIDEBAR_SYNC_EVENT));
  };

  const handleToggleDrawer = () => {
    setOpenDrawerRouteKey((prev) => (prev === routeKey ? null : routeKey));
  };

  const handleLogout = () => {
    setOpenDrawerRouteKey(null);
    logout();
    router.push('/login');
  };

  // Sin sidebar en /login, /registro, /auth/* ni para visitantes sin sesión
  const showSidebar = Boolean(
    isAuthenticated && user && !isAuthStandaloneRoute(pathname),
  );

  const orientationMeta = getOrientationMeta(
    pathname,
    searchStr,
    isAuthenticated && user ? user.rol : null,
  );

  return (
    <div className="flex min-h-screen flex-col bg-surface-page text-ink">
      {/* Skip link obligatorio para navegación por teclado */}
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[120] focus:rounded-field focus:bg-canvas focus:px-4 focus:py-2.5 focus:text-caption focus:font-bold focus:text-ink focus:shadow-overlay"
      >
        Saltar al contenido principal
      </a>

      {/* Barra superior institucional (solo la franja guinda de 64px es sticky) */}
      <Topbar
        user={user}
        isAuthenticated={isAuthenticated}
        showSidebar={showSidebar}
        drawerOpen={drawerOpen}
        menuButtonRef={menuButtonRef}
        onToggleDrawer={handleToggleDrawer}
        onLogout={handleLogout}
      />

      {/* Área principal con Sidebar colapsable (264px / 72px) en ≥1024px + Contenido fluido */}
      <div className="flex min-w-0 flex-1">
        {showSidebar && user && (
          <Sidebar
            user={user}
            pathname={pathname}
            searchStr={searchStr}
            isDesktop={isDesktop}
            sidebarCollapsed={sidebarCollapsed}
            drawerOpen={drawerOpen}
            menuButtonRef={menuButtonRef}
            onToggleCollapsed={handleToggleSidebarCollapsed}
            onCloseDrawer={() => setOpenDrawerRouteKey(null)}
            onLogout={handleLogout}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Banda de orientación (hace scroll con el contenido) */}
          {orientationMeta && <OrientationBand meta={orientationMeta} />}

          <main
            id="contenido-principal"
            tabIndex={-1}
            className="min-w-0 flex-1 outline-none"
          >
            {children}
          </main>

          <Footer />
        </div>
      </div>
    </div>
  );
};
