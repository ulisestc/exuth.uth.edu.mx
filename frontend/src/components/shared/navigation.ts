import type React from 'react';
import {
  LayoutDashboard,
  Send,
  FileText,
  UserCog,
  Briefcase,
  Building2,
  Calendar,
  ShieldCheck,
  Users,
  Search,
  Globe,
  ClipboardCheck,
  UserCheck,
  GraduationCap,
  BarChart3,
  PlusCircle,
  Download,
} from 'lucide-react';
import type { UserRole } from '@/lib/auth';
import { getRoleRedirectPath } from '@/lib/auth';

type IconComponent = React.ComponentType<{ className?: string }>;
type ActiveMatcher = (pathname: string, params: URLSearchParams) => boolean;

export interface NavSubItem {
  id: string;
  label: string;
  href: string;
  isActive: ActiveMatcher;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: IconComponent;
  isActive: ActiveMatcher;
  children?: NavSubItem[];
}

export interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PrimaryActionMeta {
  label: string;
  href?: string;
  eventName?: string;
  icon?: IconComponent;
}

export interface OrientationMeta {
  breadcrumbs?: BreadcrumbItem[];
  title: string;
  description: string;
  primaryAction?: PrimaryActionMeta;
}

/* ── Matchers y constructores reutilizables ───────────────────────────────── */

const matchExact = (route: string): ActiveMatcher => (p) => p === route;

const matchPrefix = (route: string): ActiveMatcher => (p) =>
  p === route || p.startsWith(`${route}/`);

const matchTab = (basePath: string, tab: string, isDefault = false): ActiveMatcher => (p, q) =>
  p === basePath && (isDefault ? !q.get('tab') || q.get('tab') === tab : q.get('tab') === tab);

function createTabItem(
  basePath: string,
  id: string,
  label: string,
  icon: IconComponent,
  tab: string,
  options?: { isDefault?: boolean; children?: NavSubItem[] },
): NavItem {
  const isDefault = Boolean(options?.isDefault);
  return {
    id,
    label,
    href: isDefault ? basePath : `${basePath}?tab=${tab}`,
    icon,
    isActive: matchTab(basePath, tab, isDefault),
    ...(options?.children ? { children: options.children } : {}),
  };
}

const AVISO_NAV_ITEM: NavItem = {
  id: 'aviso',
  label: 'Aviso de privacidad',
  href: '/aviso-privacidad',
  icon: ShieldCheck,
  isActive: matchExact('/aviso-privacidad'),
};

const LEGAL_NAV_GROUP: NavGroup = {
  id: 'legal',
  title: 'Información Legal',
  items: [AVISO_NAV_ITEM],
};

function buildCatalogItems(config: {
  vacantesLabel: string;
  vacantesIcon?: IconComponent;
  empresasLabel: string;
  empresasIcon?: IconComponent;
  eventosLabel: string;
  includeAviso?: boolean;
}): NavItem[] {
  const items: NavItem[] = [
    {
      id: 'cat-vacantes',
      label: config.vacantesLabel,
      href: '/vacantes',
      icon: config.vacantesIcon ?? Briefcase,
      isActive: matchPrefix('/vacantes'),
    },
    {
      id: 'cat-empresas',
      label: config.empresasLabel,
      href: '/empresas',
      icon: config.empresasIcon ?? Globe,
      isActive: matchPrefix('/empresas'),
    },
    {
      id: 'cat-eventos',
      label: config.eventosLabel,
      href: '/eventos',
      icon: Calendar,
      isActive: matchExact('/eventos'),
    },
  ];
  if (config.includeAviso) {
    items.push(AVISO_NAV_ITEM);
  }
  return items;
}

const ACTION_EXPLORAR_VACANTES: PrimaryActionMeta = {
  label: 'Explorar vacantes',
  href: '/vacantes',
  icon: Briefcase,
};

const ACTION_NUEVA_VACANTE: PrimaryActionMeta = {
  label: 'Publicar nueva vacante',
  eventName: 'uth-nueva-vacante',
  icon: PlusCircle,
};

function buildPortalMeta(
  rootLabel: string,
  rootHref: string,
  sectionLabel: string,
  title: string,
  description: string,
  options?: { isRoot?: boolean; primaryAction?: PrimaryActionMeta },
): OrientationMeta {
  return {
    breadcrumbs: [
      options?.isRoot ? { label: rootLabel } : { label: rootLabel, href: rootHref },
      { label: sectionLabel },
    ],
    title,
    description,
    ...(options?.primaryAction ? { primaryAction: options.primaryAction } : {}),
  };
}

/* ── API pública de navegación y orientación ──────────────────────────────── */

export function isAuthStandaloneRoute(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname === '/registro' ||
    pathname.startsWith('/auth/')
  );
}

export function getSidebarGroups(role: UserRole): NavGroup[] {
  switch (role) {
    case 'egresado':
      return [
        {
          id: 'mi-espacio',
          title: 'Mi Espacio Laboral',
          items: [
            createTabItem('/portal-egresado', 'eg-resumen', 'Resumen de mi portal', LayoutDashboard, 'resumen', { isDefault: true }),
            createTabItem('/portal-egresado', 'eg-postulaciones', 'Mis postulaciones', Send, 'postulaciones'),
            createTabItem('/portal-egresado', 'eg-expediente', 'Mi Currículum (CV)', FileText, 'expediente'),
            createTabItem('/portal-egresado', 'eg-perfil', 'Mis datos de contacto', UserCog, 'perfil'),
          ],
        },
        {
          id: 'bolsa-uth',
          title: 'Bolsa de Trabajo UTH',
          items: buildCatalogItems({
            vacantesLabel: 'Catálogo de vacantes',
            vacantesIcon: Briefcase,
            empresasLabel: 'Empresas vinculadas',
            empresasIcon: Building2,
            eventosLabel: 'Eventos y ferias',
          }),
        },
        LEGAL_NAV_GROUP,
      ];

    case 'empresa':
      return [
        {
          id: 'reclutamiento',
          title: 'Gestión de Reclutamiento',
          items: [
            createTabItem('/portal-empresa', 'emp-resumen', 'Resumen empresarial', LayoutDashboard, 'resumen', { isDefault: true }),
            createTabItem('/portal-empresa', 'emp-vacantes', 'Mis vacantes', Briefcase, 'vacantes'),
            createTabItem('/portal-empresa', 'emp-candidatos', 'Candidatos turnados', Users, 'candidatos'),
            createTabItem('/portal-empresa', 'emp-perfil', 'Perfil y acceso', Building2, 'perfil'),
          ],
        },
        {
          id: 'comunidad-uth',
          title: 'Comunidad UTH',
          items: buildCatalogItems({
            vacantesLabel: 'Vacantes publicadas',
            vacantesIcon: Search,
            empresasLabel: 'Directorio de empresas',
            empresasIcon: Globe,
            eventosLabel: 'Eventos de empleabilidad',
          }),
        },
        LEGAL_NAV_GROUP,
      ];

    case 'admin_uth':
    case 'soporte_ti':
      return [
        {
          id: 'operacion-vinculacion',
          title: 'Operación de Vinculación',
          items: [
            createTabItem('/admin-uth', 'adm-resumen', 'Resumen general', LayoutDashboard, 'resumen', { isDefault: true }),
            createTabItem('/admin-uth', 'adm-vacantes', 'Auditoría de vacantes', ClipboardCheck, 'vacantes'),
            createTabItem('/admin-uth', 'adm-postulaciones', 'Filtro de candidatos', UserCheck, 'postulaciones'),
            createTabItem('/admin-uth', 'adm-empresas', 'Empresas con acceso', Building2, 'empresas'),
            createTabItem('/admin-uth', 'adm-eventos', 'Gestión de eventos', Calendar, 'eventos'),
          ],
        },
        {
          id: 'padron-acreditacion',
          title: 'Padrón y Acreditación',
          items: [
            createTabItem('/admin-uth', 'adm-padron', 'Padrón de egresados', GraduationCap, 'padron', {
              children: [
                {
                  id: 'adm-padron-cuentas',
                  label: 'Cuentas y vigencia',
                  href: '/admin-uth?tab=padron&modo=cuentas',
                  isActive: (p, q) =>
                    p === '/admin-uth' &&
                    q.get('tab') === 'padron' &&
                    (!q.get('modo') || q.get('modo') === 'cuentas'),
                },
                {
                  id: 'adm-padron-excel',
                  label: 'Sábana Excel (.xlsx)',
                  href: '/admin-uth?tab=padron&modo=excel',
                  isActive: (p, q) =>
                    p === '/admin-uth' &&
                    q.get('tab') === 'padron' &&
                    q.get('modo') === 'excel',
                },
              ],
            }),
            createTabItem('/admin-uth', 'adm-reportes', 'Indicadores y reportes', BarChart3, 'reportes'),
          ],
        },
        {
          id: 'vista-catalogos',
          title: 'Vista de Catálogos',
          items: buildCatalogItems({
            vacantesLabel: 'Catálogo de vacantes',
            vacantesIcon: Briefcase,
            empresasLabel: 'Directorio de empresas',
            empresasIcon: Globe,
            eventosLabel: 'Cartelera de eventos',
            includeAviso: true,
          }),
        },
      ];
  }
}

export function getOrientationMeta(
  pathname: string,
  searchStr: string,
  role?: UserRole | null,
): OrientationMeta | null {
  if (isAuthStandaloneRoute(pathname)) return null;
  // En la portada pública para visitantes sin sesión, el Hero cumple el rol de presentación
  if (pathname === '/' && !role) return null;

  const params = new URLSearchParams(searchStr);
  const tab = params.get('tab');
  const modo = params.get('modo');
  const isStaff = role === 'admin_uth' || role === 'soporte_ti';

  if (pathname === '/') {
    return {
      title: 'Inicio · Bolsa de Trabajo UTH',
      description: 'Consulta vacantes vigentes o dirígete a las herramientas principales de tu cuenta.',
      primaryAction: role
        ? { label: 'Ir a mi portal', href: getRoleRedirectPath(role), icon: LayoutDashboard }
        : undefined,
    };
  }

  if (pathname === '/vacantes') {
    return {
      breadcrumbs: [{ label: 'Inicio', href: '/' }, { label: 'Catálogo de vacantes' }],
      title: 'Catálogo de vacantes vigentes',
      description: 'Filtra y consulta ofertas laborales y estadías verificadas por Vinculación UTH.',
      primaryAction:
        role === 'egresado'
          ? { label: 'Ver mis postulaciones', href: '/portal-egresado?tab=postulaciones', icon: Send }
          : role === 'empresa'
            ? { label: 'Ir a mis vacantes', href: '/portal-empresa?tab=vacantes', icon: Briefcase }
            : isStaff
              ? { label: 'Auditar vacantes', href: '/admin-uth?tab=vacantes', icon: ClipboardCheck }
              : undefined,
    };
  }

  if (pathname.startsWith('/vacantes/')) {
    return {
      breadcrumbs: [
        { label: 'Inicio', href: '/' },
        { label: 'Catálogo de vacantes', href: '/vacantes' },
        { label: 'Detalle de vacante' },
      ],
      title: 'Detalle de convocatoria laboral',
      description: 'Revisa actividades, requisitos y prestaciones antes de enviar tu postulación.',
    };
  }

  if (pathname === '/empresas') {
    return {
      breadcrumbs: [{ label: 'Inicio', href: '/' }, { label: 'Empresas vinculadas' }],
      title: 'Directorio de empresas vinculadas',
      description: 'Consulta las organizaciones con acceso activo y sus vacantes abiertas.',
      primaryAction: ACTION_EXPLORAR_VACANTES,
    };
  }

  if (pathname.startsWith('/empresas/')) {
    return {
      breadcrumbs: [
        { label: 'Inicio', href: '/' },
        { label: 'Empresas vinculadas', href: '/empresas' },
        { label: 'Perfil de empresa' },
      ],
      title: 'Perfil de empresa vinculada',
      description: 'Conoce la ubicación, giro productivo y ofertas vigentes de esta organización.',
    };
  }

  if (pathname === '/eventos') {
    return {
      breadcrumbs: [{ label: 'Inicio', href: '/' }, { label: 'Eventos y ferias' }],
      title: 'Eventos de empleabilidad',
      description: 'Consulta fechas y sedes de ferias de empleo, reclutamientos en campus y talleres.',
      primaryAction: isStaff
        ? { label: 'Gestionar eventos', href: '/admin-uth?tab=eventos', icon: Calendar }
        : ACTION_EXPLORAR_VACANTES,
    };
  }

  if (pathname === '/aviso-privacidad') {
    return {
      breadcrumbs: [{ label: 'Inicio', href: '/' }, { label: 'Aviso de privacidad' }],
      title: 'Aviso de privacidad y términos de uso',
      description: 'Consulta el resguardo institucional de datos personales y tus derechos ARCO.',
    };
  }

  if (pathname === '/portal-egresado') {
    const root = 'Portal de egresado';
    const href = '/portal-egresado';
    switch (tab) {
      case 'postulaciones':
        return buildPortalMeta(
          root,
          href,
          'Mis postulaciones',
          'Mis postulaciones',
          'Da seguimiento a la validación UTH y respuesta de empresas en tus solicitudes.',
          { primaryAction: ACTION_EXPLORAR_VACANTES },
        );
      case 'expediente':
        return buildPortalMeta(
          root,
          href,
          'Mi Currículum (CV)',
          'Mi Currículum Vitae en PDF',
          'Sube, previsualiza o actualiza el archivo PDF de tu Currículum Vitae para postularte.',
        );
      case 'perfil':
        return buildPortalMeta(
          root,
          href,
          'Mis datos de contacto',
          'Mis datos de contacto',
          'Consulta y mantén actualizados tu teléfono, domicilio y competencias técnicas.',
        );
      default:
        return buildPortalMeta(
          root,
          href,
          'Resumen',
          'Resumen de mi portal',
          'Consulta tu estatus en padrón, vigencia activa y actividad reciente en bolsa.',
          { isRoot: true, primaryAction: ACTION_EXPLORAR_VACANTES },
        );
    }
  }

  if (pathname === '/portal-empresa') {
    const root = 'Portal de empresa';
    const href = '/portal-empresa';
    switch (tab) {
      case 'vacantes':
        return buildPortalMeta(
          root,
          href,
          'Mis vacantes',
          'Mis vacantes registradas',
          'Administra tus convocatorias abiertas, cerradas o en validación universitaria.',
          { primaryAction: ACTION_NUEVA_VACANTE },
        );
      case 'candidatos':
        return buildPortalMeta(
          root,
          href,
          'Candidatos turnados',
          'Candidatos turnados por UTH',
          'Revisa los perfiles aprobados por Vinculación y registra tu decisión de selección.',
          { primaryAction: ACTION_NUEVA_VACANTE },
        );
      case 'perfil':
        return buildPortalMeta(
          root,
          href,
          'Perfil y acceso',
          'Perfil corporativo y acceso',
          'Consulta y actualiza el logotipo e información de contacto de tu organización.',
        );
      default:
        return buildPortalMeta(
          root,
          href,
          'Resumen empresarial',
          'Resumen empresarial',
          'Supervisa tus ofertas activas, estatus de acceso y candidatos recibidos.',
          { isRoot: true, primaryAction: ACTION_NUEVA_VACANTE },
        );
    }
  }

  if (pathname === '/admin-uth') {
    const root = role === 'soporte_ti' ? 'Consola TI' : 'Consola de vinculación';
    const href = '/admin-uth';
    switch (tab) {
      case 'vacantes':
        return buildPortalMeta(
          root,
          href,
          'Auditoría de vacantes',
          'Auditoría de vacantes laborales',
          'Revisa, aprueba o rechaza las convocatorias registradas por las empresas.',
        );
      case 'postulaciones':
        return buildPortalMeta(
          root,
          href,
          'Filtro de candidatos',
          'Filtro institucional de candidatos',
          'Valida que cada egresado cubra el perfil académico antes de turnarlo a la empresa.',
        );
      case 'empresas':
        return buildPortalMeta(
          root,
          href,
          'Empresas con acceso',
          'Directorio y acceso de empresas',
          'Supervisa las organizaciones vinculadas y administra el estado de su acceso.',
        );
      case 'padron':
        return {
          breadcrumbs: [
            { label: root, href },
            { label: 'Padrón de egresados', href: '/admin-uth?tab=padron' },
            { label: modo === 'excel' ? 'Sábana Excel' : 'Cuentas y vigencia' },
          ],
          title:
            modo === 'excel'
              ? 'Padrón oficial de Servicios Escolares (.xlsx)'
              : 'Control de cuentas y vigencia de egresados',
          description:
            modo === 'excel'
              ? 'Importa la sábana oficial en Excel y consulta el histórico escolar de egresados.'
              : 'Valida matrículas manualmente y administra el acceso activo por 6 meses en bolsa.',
        };
      case 'eventos':
        return buildPortalMeta(
          root,
          href,
          'Gestión de eventos',
          'Gestión de eventos de empleabilidad',
          'Crea, edita y publica ferias de empleo, reclutamientos y talleres en campus.',
          {
            primaryAction: {
              label: 'Publicar nuevo evento',
              eventName: 'uth-nuevo-evento',
              icon: PlusCircle,
            },
          },
        );
      case 'reportes':
        return buildPortalMeta(
          root,
          href,
          'Indicadores y reportes',
          'Indicadores y reportes CACEI / ISO',
          'Consulta tasas de colocación laboral y descarga reportes oficiales de auditoría.',
          {
            primaryAction: {
              label: 'Exportar CACEI (.xlsx)',
              eventName: 'uth-exportar-cacei',
              icon: Download,
            },
          },
        );
      default:
        return buildPortalMeta(
          root,
          href,
          'Resumen general',
          'Resumen general de operación',
          'Supervisa los indicadores clave del día y accede directamente a cada módulo administrativo.',
          { isRoot: true },
        );
    }
  }

  return null;
}
