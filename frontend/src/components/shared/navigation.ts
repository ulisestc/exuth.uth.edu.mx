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

export interface NavSubItem {
  id: string;
  label: string;
  href: string;
  isActive: (pathname: string, params: URLSearchParams) => boolean;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: (pathname: string, params: URLSearchParams) => boolean;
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

export interface OrientationMeta {
  breadcrumbs?: BreadcrumbItem[];
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    href?: string;
    eventName?: string;
    icon?: React.ComponentType<{ className?: string }>;
  };
}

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
            {
              id: 'eg-resumen',
              label: 'Resumen de mi portal',
              href: '/portal-egresado',
              icon: LayoutDashboard,
              isActive: (p, q) =>
                p === '/portal-egresado' && (!q.get('tab') || q.get('tab') === 'resumen'),
            },
            {
              id: 'eg-postulaciones',
              label: 'Mis postulaciones',
              href: '/portal-egresado?tab=postulaciones',
              icon: Send,
              isActive: (p, q) => p === '/portal-egresado' && q.get('tab') === 'postulaciones',
            },
            {
              id: 'eg-expediente',
              label: 'Mi CV y documentos',
              href: '/portal-egresado?tab=expediente',
              icon: FileText,
              isActive: (p, q) => p === '/portal-egresado' && q.get('tab') === 'expediente',
            },
            {
              id: 'eg-perfil',
              label: 'Mis datos de contacto',
              href: '/portal-egresado?tab=perfil',
              icon: UserCog,
              isActive: (p, q) => p === '/portal-egresado' && q.get('tab') === 'perfil',
            },
          ],
        },
        {
          id: 'bolsa-uth',
          title: 'Bolsa de Trabajo UTH',
          items: [
            {
              id: 'cat-vacantes',
              label: 'Catálogo de vacantes',
              href: '/vacantes',
              icon: Briefcase,
              isActive: (p) => p === '/vacantes' || p.startsWith('/vacantes/'),
            },
            {
              id: 'cat-empresas',
              label: 'Empresas vinculadas',
              href: '/empresas',
              icon: Building2,
              isActive: (p) => p === '/empresas' || p.startsWith('/empresas/'),
            },
            {
              id: 'cat-eventos',
              label: 'Eventos y ferias',
              href: '/eventos',
              icon: Calendar,
              isActive: (p) => p === '/eventos',
            },
          ],
        },
        {
          id: 'legal',
          title: 'Información Legal',
          items: [
            {
              id: 'aviso',
              label: 'Aviso de privacidad',
              href: '/aviso-privacidad',
              icon: ShieldCheck,
              isActive: (p) => p === '/aviso-privacidad',
            },
          ],
        },
      ];

    case 'empresa':
      return [
        {
          id: 'reclutamiento',
          title: 'Gestión de Reclutamiento',
          items: [
            {
              id: 'emp-resumen',
              label: 'Resumen empresarial',
              href: '/portal-empresa',
              icon: LayoutDashboard,
              isActive: (p, q) =>
                p === '/portal-empresa' && (!q.get('tab') || q.get('tab') === 'resumen'),
            },
            {
              id: 'emp-vacantes',
              label: 'Mis vacantes',
              href: '/portal-empresa?tab=vacantes',
              icon: Briefcase,
              isActive: (p, q) => p === '/portal-empresa' && q.get('tab') === 'vacantes',
            },
            {
              id: 'emp-candidatos',
              label: 'Candidatos turnados',
              href: '/portal-empresa?tab=candidatos',
              icon: Users,
              isActive: (p, q) => p === '/portal-empresa' && q.get('tab') === 'candidatos',
            },
            {
              id: 'emp-perfil',
              label: 'Perfil y convenio',
              href: '/portal-empresa?tab=perfil',
              icon: Building2,
              isActive: (p, q) => p === '/portal-empresa' && q.get('tab') === 'perfil',
            },
          ],
        },
        {
          id: 'comunidad-uth',
          title: 'Comunidad UTH',
          items: [
            {
              id: 'cat-vacantes',
              label: 'Vacantes publicadas',
              href: '/vacantes',
              icon: Search,
              isActive: (p) => p === '/vacantes' || p.startsWith('/vacantes/'),
            },
            {
              id: 'cat-empresas',
              label: 'Directorio de empresas',
              href: '/empresas',
              icon: Globe,
              isActive: (p) => p === '/empresas' || p.startsWith('/empresas/'),
            },
            {
              id: 'cat-eventos',
              label: 'Eventos de empleabilidad',
              href: '/eventos',
              icon: Calendar,
              isActive: (p) => p === '/eventos',
            },
          ],
        },
        {
          id: 'legal',
          title: 'Información Legal',
          items: [
            {
              id: 'aviso',
              label: 'Aviso de privacidad',
              href: '/aviso-privacidad',
              icon: ShieldCheck,
              isActive: (p) => p === '/aviso-privacidad',
            },
          ],
        },
      ];

    case 'admin_uth':
    case 'soporte_ti':
      return [
        {
          id: 'operacion-vinculacion',
          title: 'Operación de Vinculación',
          items: [
            {
              id: 'adm-vacantes',
              label: 'Auditoría de vacantes',
              href: '/admin-uth',
              icon: ClipboardCheck,
              isActive: (p, q) =>
                p === '/admin-uth' && (!q.get('tab') || q.get('tab') === 'vacantes'),
            },
            {
              id: 'adm-postulaciones',
              label: 'Filtro de candidatos',
              href: '/admin-uth?tab=postulaciones',
              icon: UserCheck,
              isActive: (p, q) => p === '/admin-uth' && q.get('tab') === 'postulaciones',
            },
            {
              id: 'adm-empresas',
              label: 'Empresas en convenio',
              href: '/admin-uth?tab=empresas',
              icon: Building2,
              isActive: (p, q) => p === '/admin-uth' && q.get('tab') === 'empresas',
            },
          ],
        },
        {
          id: 'padron-acreditacion',
          title: 'Padrón y Acreditación',
          items: [
            {
              id: 'adm-padron',
              label: 'Padrón de egresados',
              href: '/admin-uth?tab=padron',
              icon: GraduationCap,
              isActive: (p, q) => p === '/admin-uth' && q.get('tab') === 'padron',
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
            },
            {
              id: 'adm-eventos',
              label: 'Gestión de eventos',
              href: '/admin-uth?tab=eventos',
              icon: Calendar,
              isActive: (p, q) => p === '/admin-uth' && q.get('tab') === 'eventos',
            },
            {
              id: 'adm-reportes',
              label: 'Indicadores y reportes',
              href: '/admin-uth?tab=reportes',
              icon: BarChart3,
              isActive: (p, q) => p === '/admin-uth' && q.get('tab') === 'reportes',
            },
          ],
        },
        {
          id: 'vista-catalogos',
          title: 'Vista de Catálogos',
          items: [
            {
              id: 'cat-vacantes',
              label: 'Catálogo de vacantes',
              href: '/vacantes',
              icon: Briefcase,
              isActive: (p) => p === '/vacantes' || p.startsWith('/vacantes/'),
            },
            {
              id: 'cat-empresas',
              label: 'Directorio de empresas',
              href: '/empresas',
              icon: Globe,
              isActive: (p) => p === '/empresas' || p.startsWith('/empresas/'),
            },
            {
              id: 'cat-eventos',
              label: 'Cartelera de eventos',
              href: '/eventos',
              icon: Calendar,
              isActive: (p) => p === '/eventos',
            },
            {
              id: 'aviso',
              label: 'Aviso de privacidad',
              href: '/aviso-privacidad',
              icon: ShieldCheck,
              isActive: (p) => p === '/aviso-privacidad',
            },
          ],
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

  if (pathname === '/') {
    return {
      title: 'Inicio · Bolsa de Trabajo UTH',
      description: 'Consulta vacantes vigentes o dirígete a las herramientas principales de tu cuenta.',
      primaryAction: role
        ? {
            label: 'Ir a mi portal',
            href: getRoleRedirectPath(role),
            icon: LayoutDashboard,
          }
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
            : role === 'admin_uth' || role === 'soporte_ti'
              ? { label: 'Auditar vacantes', href: '/admin-uth', icon: ClipboardCheck }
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
      description: 'Consulta las organizaciones con convenio vigente y sus vacantes abiertas.',
      primaryAction: { label: 'Explorar vacantes', href: '/vacantes', icon: Briefcase },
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
      primaryAction:
        role === 'admin_uth' || role === 'soporte_ti'
          ? { label: 'Gestionar eventos', href: '/admin-uth?tab=eventos', icon: Calendar }
          : { label: 'Explorar vacantes', href: '/vacantes', icon: Briefcase },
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
    switch (tab) {
      case 'postulaciones':
        return {
          breadcrumbs: [
            { label: 'Portal de egresado', href: '/portal-egresado' },
            { label: 'Mis postulaciones' },
          ],
          title: 'Mis postulaciones',
          description: 'Da seguimiento a la validación UTH y respuesta de empresas en tus solicitudes.',
          primaryAction: { label: 'Explorar vacantes', href: '/vacantes', icon: Briefcase },
        };
      case 'expediente':
        return {
          breadcrumbs: [
            { label: 'Portal de egresado', href: '/portal-egresado' },
            { label: 'Mi CV y documentos' },
          ],
          title: 'Mi CV y documentos',
          description: 'Sube tu Currículum Vitae en PDF y documentos probatorios para postularte.',
        };
      case 'perfil':
        return {
          breadcrumbs: [
            { label: 'Portal de egresado', href: '/portal-egresado' },
            { label: 'Mis datos de contacto' },
          ],
          title: 'Mis datos de contacto',
          description: 'Consulta y mantén actualizados tu teléfono, domicilio y competencias técnicas.',
        };
      default:
        return {
          breadcrumbs: [{ label: 'Portal de egresado' }, { label: 'Resumen' }],
          title: 'Resumen de mi portal',
          description: 'Consulta tu estatus en padrón, vigencia activa y actividad reciente en bolsa.',
          primaryAction: { label: 'Explorar vacantes', href: '/vacantes', icon: Briefcase },
        };
    }
  }

  if (pathname === '/portal-empresa') {
    switch (tab) {
      case 'vacantes':
        return {
          breadcrumbs: [
            { label: 'Portal de empresa', href: '/portal-empresa' },
            { label: 'Mis vacantes' },
          ],
          title: 'Mis vacantes registradas',
          description: 'Administra tus convocatorias abiertas, cerradas o en validación universitaria.',
          primaryAction: {
            label: 'Publicar nueva vacante',
            eventName: 'uth-nueva-vacante',
            icon: PlusCircle,
          },
        };
      case 'candidatos':
        return {
          breadcrumbs: [
            { label: 'Portal de empresa', href: '/portal-empresa' },
            { label: 'Candidatos turnados' },
          ],
          title: 'Candidatos turnados por UTH',
          description: 'Revisa los perfiles aprobados por Vinculación y registra tu decisión de selección.',
          primaryAction: {
            label: 'Publicar nueva vacante',
            eventName: 'uth-nueva-vacante',
            icon: PlusCircle,
          },
        };
      case 'perfil':
        return {
          breadcrumbs: [
            { label: 'Portal de empresa', href: '/portal-empresa' },
            { label: 'Perfil y convenio' },
          ],
          title: 'Perfil corporativo y convenio',
          description: 'Consulta y actualiza el logotipo e información de contacto de tu organización.',
        };
      default:
        return {
          breadcrumbs: [{ label: 'Portal de empresa' }, { label: 'Resumen empresarial' }],
          title: 'Resumen empresarial',
          description: 'Supervisa tus ofertas activas, estatus de convenio y candidatos recibidos.',
          primaryAction: {
            label: 'Publicar nueva vacante',
            eventName: 'uth-nueva-vacante',
            icon: PlusCircle,
          },
        };
    }
  }

  if (pathname === '/admin-uth') {
    const rootLabel = role === 'soporte_ti' ? 'Consola TI' : 'Consola de vinculación';
    switch (tab) {
      case 'postulaciones':
        return {
          breadcrumbs: [
            { label: rootLabel, href: '/admin-uth' },
            { label: 'Filtro de candidatos' },
          ],
          title: 'Filtro institucional de candidatos',
          description: 'Valida que cada egresado cubra el perfil académico antes de turnarlo a la empresa.',
        };
      case 'empresas':
        return {
          breadcrumbs: [
            { label: rootLabel, href: '/admin-uth' },
            { label: 'Empresas en convenio' },
          ],
          title: 'Directorio y validación de empresas',
          description: 'Supervisa las organizaciones vinculadas y administra el estado de su convenio.',
        };
      case 'padron':
        return {
          breadcrumbs: [
            { label: rootLabel, href: '/admin-uth' },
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
        return {
          breadcrumbs: [
            { label: rootLabel, href: '/admin-uth' },
            { label: 'Gestión de eventos' },
          ],
          title: 'Gestión de eventos de empleabilidad',
          description: 'Crea, edita y publica ferias de empleo, reclutamientos y talleres en campus.',
          primaryAction: {
            label: 'Publicar nuevo evento',
            eventName: 'uth-nuevo-evento',
            icon: PlusCircle,
          },
        };
      case 'reportes':
        return {
          breadcrumbs: [
            { label: rootLabel, href: '/admin-uth' },
            { label: 'Indicadores y reportes' },
          ],
          title: 'Indicadores y reportes CACEI / ISO',
          description: 'Consulta tasas de colocación laboral y descarga reportes oficiales de auditoría.',
          primaryAction: {
            label: 'Exportar CACEI (.xlsx)',
            eventName: 'uth-exportar-cacei',
            icon: Download,
          },
        };
      default:
        return {
          breadcrumbs: [{ label: rootLabel }, { label: 'Auditoría de vacantes' }],
          title: 'Auditoría de vacantes laborales',
          description: 'Revisa, aprueba o rechaza las convocatorias registradas por las empresas.',
        };
    }
  }

  return null;
}
