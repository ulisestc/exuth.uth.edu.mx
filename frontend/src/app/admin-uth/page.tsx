'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getRoleRedirectPath } from '@/lib/auth';
import {
  ExternalLink,
  FileCode,
  Database,
  RefreshCw,
  ClipboardCheck,
  UserCheck,
  Building2,
  Calendar,
  GraduationCap,
  BarChart3,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import VacantesAuditor from '@/components/admin/VacantesAuditor';
import PostulacionesFiltro from '@/components/admin/PostulacionesFiltro';
import EmpresasValidador from '@/components/admin/EmpresasValidador';
import PadronManager from '@/components/admin/PadronManager';
import EventosManager from '@/components/admin/EventosManager';
import ReportesDashboard from '@/components/admin/ReportesDashboard';
import {
  fetchPadronEgresados,
  fetchReportsDashboard,
  descargarReporteColocacionExcel,
} from '@/lib/api';
import {
  Container,
  Card,
  StatTile,
  Button,
  useTabParam,
  StatusPill,
  PageLoader,
  Alert,
  Tag,
} from '@/components/ui';

type AdminTab =
  | 'resumen'
  | 'vacantes'
  | 'postulaciones'
  | 'empresas'
  | 'padron'
  | 'eventos'
  | 'reportes';

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1').replace(
  /\/api\/v1\/?$/,
  '',
);

export default function AdminUthPage() {
  const router = useRouter();
  const { user, accessToken, isAuthenticated, isLoading } = useAuth();

  const [tab, setTab] = useTabParam<AdminTab>(
    ['resumen', 'vacantes', 'postulaciones', 'empresas', 'padron', 'eventos', 'reportes'],
    'resumen',
  );

  // Métricas en vivo
  const [stats, setStats] = useState({
    vacantesPendientes: 0,
    vacantesActivas: 0,
    postulacionesPendientes: 0,
    postulacionesTurnadas: 0,
    empresasActivas: 0,
    colocados: 0,
    padronTotal: 0,
    egresadosPorValidar: 0,
  });
  const [loadingStats, setLoadingStats] = useState<boolean>(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [notificacionExport, setNotificacionExport] = useState<{
    tipo: 'success' | 'danger';
    mensaje: string;
  } | null>(null);

  const notifyUrlSync = () => {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    });
    setTimeout(() => {
      window.dispatchEvent(new Event('uth-url-sync'));
    }, 50);
  };

  const handleExportarExcel = async () => {
    if (!accessToken) return;
    window.dispatchEvent(
      new CustomEvent('uth-action-busy', {
        detail: { eventName: 'uth-exportar-cacei', busy: true },
      }),
    );
    setNotificacionExport(null);
    try {
      const res = await descargarReporteColocacionExcel(accessToken);
      if (res.success) {
        setNotificacionExport({
          tipo: 'success',
          mensaje: `Reporte de colocación generado: ${
            res.filename || 'Reporte_Colocacion_Laboral_UTH.xlsx'
          }`,
        });
        setTimeout(() => setNotificacionExport(null), 8000);
      } else {
        setNotificacionExport({
          tipo: 'danger',
          mensaje: res.error || 'No se pudo generar el reporte en Excel.',
        });
      }
    } catch (err: any) {
      setNotificacionExport({
        tipo: 'danger',
        mensaje: err.message || 'Error de conexión al generar el reporte.',
      });
    } finally {
      window.dispatchEvent(
        new CustomEvent('uth-action-busy', {
          detail: { eventName: 'uth-exportar-cacei', busy: false },
        }),
      );
    }
  };

  const exportHandlerRef = useRef(handleExportarExcel);

  useEffect(() => {
    exportHandlerRef.current = handleExportarExcel;
  });

  useEffect(() => {
    const onExport = () => {
      exportHandlerRef.current();
    };
    window.addEventListener('uth-exportar-cacei', onExport);
    return () => window.removeEventListener('uth-exportar-cacei', onExport);
  }, []);

  const loadStats = async () => {
    if (!accessToken) return;
    setLoadingStats(true);
    setStatsError(null);
    try {
      const [dashboard, padr] = await Promise.all([
        fetchReportsDashboard(accessToken),
        fetchPadronEgresados(accessToken),
      ]);

      if (dashboard) {
        setStats({
          vacantesPendientes: dashboard.vacantes.pendientes,
          vacantesActivas: dashboard.vacantes.aprobadas,
          postulacionesPendientes: dashboard.postulaciones.en_revision_uth,
          postulacionesTurnadas: dashboard.postulaciones.enviadas_empresa,
          empresasActivas: dashboard.empresas.total,
          colocados: dashboard.egresados.colocados,
          padronTotal: padr.count,
          egresadosPorValidar: Math.max(
            0,
            dashboard.egresados.total - dashboard.egresados.verificados_padron,
          ),
        });
      } else {
        setStatsError('No fue posible sincronizar las métricas globales del servidor.');
      }
    } catch (err) {
      console.error('Error cargando métricas UTH:', err);
      setStatsError('Error de conexión al consultar los indicadores de la consola.');
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push('/login?redirect=/admin-uth');
      } else if (user && user.rol !== 'admin_uth' && user.rol !== 'soporte_ti') {
        router.replace(getRoleRedirectPath(user.rol));
      }
    }
  }, [isLoading, isAuthenticated, user, router]);

  useEffect(() => {
    if (accessToken && user && (user.rol === 'admin_uth' || user.rol === 'soporte_ti')) {
      loadStats();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, user]);

  if (isLoading) {
    return <PageLoader label="Iniciando consola institucional UTH…" />;
  }

  if (!user || !accessToken || (user.rol !== 'admin_uth' && user.rol !== 'soporte_ti')) {
    return null;
  }

  return (
    <div className="min-h-[85vh] min-w-0 bg-surface-page flex flex-col">
      <div className="min-w-0 w-full py-[var(--space-lg)] lg:py-[var(--space-xl)] flex-1">
        <Container size="console" className="space-y-[var(--space-lg)] lg:space-y-[var(--space-xl)]">
          {/* Alerta de exportación si aplica */}
          {notificacionExport && (
            <Alert
              tone={notificacionExport.tipo}
              title={notificacionExport.tipo === 'success' ? 'Reporte generado' : 'Aviso de exportación'}
            >
              {notificacionExport.mensaje}
            </Alert>
          )}

          {/* ── PANTALLA INICIAL: RESUMEN GENERAL DE OPERACIÓN ────────── */}
          {tab === 'resumen' && (
            <div className="space-y-8 animate-fade-in">
              {/* Banner Institucional de Sesión */}
              <Card tone="parchment" padded className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone="brand">
                        {user.rol === 'soporte_ti'
                          ? 'Soporte TI e Infraestructura'
                          : 'Dirección de Vinculación y Extensión'}
                      </StatusPill>
                      <span className="truncate text-caption text-ink-muted">{user.email}</span>
                    </div>

                    <h1 className="text-display-md text-ink font-semibold">
                      Bienvenida(o), {user.nombres} {user.apellido_paterno}
                    </h1>
                    <p className="text-caption text-ink-64">
                      Centro de operación diaria para auditoría de vacantes, filtro de candidatos, acceso empresarial, padrón y eventos UTH.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="pearl"
                      size="sm"
                      icon={<RefreshCw className={`size-3.5 ${loadingStats ? 'animate-spin' : ''}`} />}
                      onClick={loadStats}
                    >
                      Actualizar métricas
                    </Button>

                    {user.rol === 'soporte_ti' && (
                      <>
                        <a
                          href={`${API_ORIGIN}/admin/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="press inline-flex min-h-10 items-center gap-1.5 rounded-field bg-canvas px-3.5 text-caption font-bold text-ink ring-1 ring-inset ring-hairline hover:bg-pearl"
                          title="Abrir Django Admin"
                        >
                          <Database className="size-3.5 text-primary" />
                          <span>Django Admin</span>
                          <ExternalLink className="size-3 text-ink-muted" />
                        </a>

                        <a
                          href={`${API_ORIGIN}/api/v1/docs`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="press inline-flex min-h-10 items-center gap-1.5 rounded-field bg-canvas px-3.5 text-caption font-bold text-ink ring-1 ring-inset ring-hairline hover:bg-pearl"
                          title="Abrir Swagger OpenAPI"
                        >
                          <FileCode className="size-3.5 text-primary" />
                          <span>API Docs</span>
                          <ExternalLink className="size-3 text-ink-muted" />
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </Card>

              {statsError && (
                <Alert
                  tone="danger"
                  title="No se pudieron actualizar las métricas"
                  action={
                    <Button variant="secondary" size="sm" onClick={loadStats} loading={loadingStats}>
                      Reintentar
                    </Button>
                  }
                >
                  {statsError}
                </Alert>
              )}

              {/* 4 Indicadores Globales Clave */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setTab('vacantes');
                    notifyUrlSync();
                  }}
                  className="text-left cursor-pointer transition-transform hover:scale-[1.01]"
                >
                  <StatTile
                    label="Vacantes por Auditar"
                    value={loadingStats ? '…' : stats.vacantesPendientes}
                    hint={`${stats.vacantesActivas} vacantes activas en bolsa`}
                    tone="canvas"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('postulaciones');
                    notifyUrlSync();
                  }}
                  className="text-left cursor-pointer transition-transform hover:scale-[1.01]"
                >
                  <StatTile
                    label="Candidatos por Turnar"
                    value={loadingStats ? '…' : stats.postulacionesPendientes}
                    hint={`${stats.postulacionesTurnadas} enviados a empresas`}
                    tone="canvas"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('empresas');
                    notifyUrlSync();
                  }}
                  className="text-left cursor-pointer transition-transform hover:scale-[1.01]"
                >
                  <StatTile
                    label="Empresas Activas"
                    value={loadingStats ? '…' : stats.empresasActivas}
                    hint="Organizaciones con acceso activo"
                    tone="canvas"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('reportes');
                    notifyUrlSync();
                  }}
                  className="text-left cursor-pointer transition-transform hover:scale-[1.01]"
                >
                  <StatTile
                    label="Colocaciones UTH"
                    value={loadingStats ? '…' : stats.colocados}
                    hint="Egresados contratados (CACEI)"
                    tone="canvas"
                  />
                </button>
              </div>

              {/* Accesos Rápidos a Módulos (alineados con el Sidebar) */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-tagline text-ink font-semibold">
                    Secciones de la Consola Institucional
                  </h2>
                  <p className="text-caption text-ink-64">
                    Selecciona el módulo operativo que deseas administrar.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {/* 1. Auditoría de vacantes */}
                  <Card padded className="flex flex-col justify-between space-y-5 bg-canvas">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="size-10 rounded-field bg-primary-tint flex items-center justify-center text-primary">
                          <ClipboardCheck className="size-5" />
                        </div>
                        {!loadingStats && stats.vacantesPendientes > 0 ? (
                          <StatusPill tone="warning">
                            {stats.vacantesPendientes} por auditar
                          </StatusPill>
                        ) : (
                          <Tag>{stats.vacantesActivas} publicadas</Tag>
                        )}
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-body-strong text-ink">Auditoría de vacantes</h3>
                        <p className="text-caption text-ink-64 leading-relaxed">
                          Revisa, aprueba o rechaza las convocatorias laborales registradas por las empresas.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      iconRight={<ArrowRight className="size-3.5" />}
                      onClick={() => {
                        setTab('vacantes');
                        notifyUrlSync();
                      }}
                    >
                      Ir a auditoría de vacantes
                    </Button>
                  </Card>

                  {/* 2. Filtro de candidatos */}
                  <Card padded className="flex flex-col justify-between space-y-5 bg-canvas">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="size-10 rounded-field bg-primary-tint flex items-center justify-center text-primary">
                          <UserCheck className="size-5" />
                        </div>
                        {!loadingStats && stats.postulacionesPendientes > 0 ? (
                          <StatusPill tone="warning">
                            {stats.postulacionesPendientes} en revisión
                          </StatusPill>
                        ) : (
                          <Tag>{stats.postulacionesTurnadas} turnados</Tag>
                        )}
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-body-strong text-ink">Filtro de candidatos</h3>
                        <p className="text-caption text-ink-64 leading-relaxed">
                          Valida el Currículum Vitae de cada egresado antes de turnarlo a la empresa empleadora.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      iconRight={<ArrowRight className="size-3.5" />}
                      onClick={() => {
                        setTab('postulaciones');
                        notifyUrlSync();
                      }}
                    >
                      Ir al filtro de candidatos
                    </Button>
                  </Card>

                  {/* 3. Empresas con acceso */}
                  <Card padded className="flex flex-col justify-between space-y-5 bg-canvas">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="size-10 rounded-field bg-primary-tint flex items-center justify-center text-primary">
                          <Building2 className="size-5" />
                        </div>
                        <Tag>{loadingStats ? '…' : `${stats.empresasActivas} activas`}</Tag>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-body-strong text-ink">Empresas con acceso</h3>
                        <p className="text-caption text-ink-64 leading-relaxed">
                          Consulta el directorio corporativo y administra la activación o suspensión de su acceso.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      iconRight={<ArrowRight className="size-3.5" />}
                      onClick={() => {
                        setTab('empresas');
                        notifyUrlSync();
                      }}
                    >
                      Ir a empresas con acceso
                    </Button>
                  </Card>

                  {/* 4. Gestión de eventos */}
                  <Card padded className="flex flex-col justify-between space-y-5 bg-canvas">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="size-10 rounded-field bg-primary-tint flex items-center justify-center text-primary">
                          <Calendar className="size-5" />
                        </div>
                        <Tag>Ferias y talleres</Tag>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-body-strong text-ink">Gestión de eventos</h3>
                        <p className="text-caption text-ink-64 leading-relaxed">
                          Publica y actualiza ferias de empleo, reclutamientos masivos, conferencias y talleres UTH.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      iconRight={<ArrowRight className="size-3.5" />}
                      onClick={() => {
                        setTab('eventos');
                        notifyUrlSync();
                      }}
                    >
                      Ir a gestión de eventos
                    </Button>
                  </Card>

                  {/* 5. Padrón de egresados */}
                  <Card padded className="flex flex-col justify-between space-y-5 bg-canvas">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="size-10 rounded-field bg-primary-tint flex items-center justify-center text-primary">
                          <GraduationCap className="size-5" />
                        </div>
                        {!loadingStats && stats.egresadosPorValidar > 0 ? (
                          <StatusPill tone="info">
                            {stats.egresadosPorValidar} por validar
                          </StatusPill>
                        ) : (
                          <Tag>{loadingStats ? '…' : `${stats.padronTotal} en padrón`}</Tag>
                        )}
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-body-strong text-ink">Padrón de egresados</h3>
                        <p className="text-caption text-ink-64 leading-relaxed">
                          Administra cuentas activas por 6 meses, validación manual e importación de sábana Excel.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/admin-uth?tab=padron&modo=cuentas"
                        onClick={notifyUrlSync}
                        className="press inline-flex min-h-9 items-center justify-center gap-1.5 rounded-field bg-parchment px-3 text-caption font-semibold text-ink ring-1 ring-inset ring-hairline hover:bg-divider/50"
                      >
                        <span>Cuentas</span>
                      </Link>
                      <Link
                        href="/admin-uth?tab=padron&modo=excel"
                        onClick={notifyUrlSync}
                        className="press inline-flex min-h-9 items-center justify-center gap-1.5 rounded-field bg-parchment px-3 text-caption font-semibold text-ink ring-1 ring-inset ring-hairline hover:bg-divider/50"
                      >
                        <FileSpreadsheet className="size-3.5 text-primary shrink-0" />
                        <span>Sábana Excel</span>
                      </Link>
                    </div>
                  </Card>

                  {/* 6. Indicadores y reportes */}
                  <Card padded className="flex flex-col justify-between space-y-5 bg-canvas">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="size-10 rounded-field bg-primary-tint flex items-center justify-center text-primary">
                          <BarChart3 className="size-5" />
                        </div>
                        <Tag>CACEI / ISO</Tag>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-body-strong text-ink">Indicadores y reportes</h3>
                        <p className="text-caption text-ink-64 leading-relaxed">
                          Consulta tasas de colocación institucional por programa educativo y exporta reportes Excel.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      iconRight={<ArrowRight className="size-3.5" />}
                      onClick={() => {
                        setTab('reportes');
                        notifyUrlSync();
                      }}
                    >
                      Ir a indicadores y reportes
                    </Button>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ── PESTAÑAS OPERATIVAS LIMPIAS (SIN REPETIR 4 KPIs) ──────── */}
          {tab !== 'resumen' && (
            <div className="min-w-0 animate-fade-in">
              {tab === 'vacantes' && (
                <VacantesAuditor token={accessToken} onStatsChange={loadStats} />
              )}

              {tab === 'postulaciones' && (
                <PostulacionesFiltro token={accessToken} onStatsChange={loadStats} />
              )}

              {tab === 'empresas' && (
                <EmpresasValidador token={accessToken} onStatsChange={loadStats} />
              )}

              {tab === 'padron' && (
                <PadronManager token={accessToken} onStatsChange={loadStats} />
              )}

              {tab === 'eventos' && (
                <EventosManager token={accessToken} />
              )}

              {tab === 'reportes' && (
                <ReportesDashboard token={accessToken} />
              )}
            </div>
          )}
        </Container>
      </div>
    </div>
  );
}
