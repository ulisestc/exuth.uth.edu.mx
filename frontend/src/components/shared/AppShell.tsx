'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Topbar, OrientationBand } from './Navbar';
import { Sidebar } from './Sidebar';
import { Footer } from './Footer';
import { getOrientationMeta, isAuthStandaloneRoute } from './navigation';

const SIDEBAR_STORAGE_KEY = 'uth_sidebar_collapsed';
const SIDEBAR_SYNC_EVENT = 'uth-sidebar-sync';

function subscribeSidebarPref(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(SIDEBAR_SYNC_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SIDEBAR_SYNC_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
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

  const collapsed = useSyncExternalStore(
    subscribeSidebarPref,
    getSidebarCollapsedSnapshot,
    () => false,
  );

  const searchStr = useSyncExternalStore(
    subscribeUrlSearch,
    getUrlSearchSnapshot,
    () => '',
  );

  // El drawer móvil se asocia a la ruta activa para cerrarse automáticamente al navegar
  const routeKey = `${pathname}${searchStr}`;
  const [openDrawerRouteKey, setOpenDrawerRouteKey] = useState<string | null>(null);
  const drawerOpen = openDrawerRouteKey === routeKey;

  const handleToggleCollapse = () => {
    try {
      const next = !getSidebarCollapsedSnapshot();
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      window.dispatchEvent(new Event(SIDEBAR_SYNC_EVENT));
    } catch {
      // Ignorar si localStorage no está disponible
    }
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
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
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
        onOpenDrawer={() => setOpenDrawerRouteKey(routeKey)}
        onLogout={handleLogout}
      />

      {/* Área principal con Sidebar lateral fijo en escritorio + Contenido */}
      <div className="flex min-w-0 flex-1">
        {showSidebar && user && (
          <Sidebar
            user={user}
            pathname={pathname}
            searchStr={searchStr}
            collapsed={collapsed}
            onToggleCollapse={handleToggleCollapse}
            drawerOpen={drawerOpen}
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
