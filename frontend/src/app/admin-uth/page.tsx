'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getRoleRedirectPath } from '@/lib/auth';
import {
  ShieldCheck,
  ExternalLink,
  FileCode,
  Users,
  Database,
  RefreshCw,
  Terminal,
  Clock,
  Award,
} from 'lucide-react';
import VacantesAuditor from '@/components/admin/VacantesAuditor';
import PostulacionesFiltro from '@/components/admin/PostulacionesFiltro';
import EmpresasValidador from '@/components/admin/EmpresasValidador';
import PadronManager from '@/components/admin/PadronManager';
import EventosManager from '@/components/admin/EventosManager';
import ReportesDashboard from '@/components/admin/ReportesDashboard';
import {
  fetchAdminVacantes,
  fetchAdminPostulaciones,
  fetchAdminEmpresas,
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
} from '@/components/ui';

type AdminTab = 'vacantes' | 'postulaciones' | 'empresas' | 'padron' | 'eventos' | 'reportes';

export default function AdminUthPage() {
  const router = useRouter();
  const { user, accessToken, isAuthenticated, isLoading, logout } = useAuth();

  const [tab, setTab] = useTabParam<AdminTab>(
    ['vacantes', 'postulaciones', 'empresas', 'padron', 'eventos', 'reportes'],
    'vacantes'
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
  const [notificacionExport, setNotificacionExport] = useState<{
    tipo: 'success' | 'danger';
    mensaje: string;
  } | null>(null);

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
    try {
      const [dashboard, padr] = await Promise.all([
        fetchReportsDashboard(accessToken).catch(() => null),
        fetchPadronEgresados(accessToken).catch(() => ({ count: 0 })),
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
            dashboard.egresados.total - dashboard.egresados.verificados_padron
          ),
        });
      } else {
        const [vacs, posts, emps] = await Promise.all([
          fetchAdminVacantes(accessToken, 'todas').catch(() => []),
          fetchAdminPostulaciones(accessToken, 'todas').catch(() => []),
          fetchAdminEmpresas(accessToken, 'todas').catch(() => []),
        ]);
        setStats({
          vacantesPendientes: vacs.filter((v) => v.status === 'pendiente').length,
          vacantesActivas: vacs.filter((v) => v.status === 'aprobada').length,
          postulacionesPendientes: posts.filter((p) => p.estado === 'revision_uth').length,
          postulacionesTurnadas: posts.filter((p) => p.estado === 'enviada_empresa').length,
          empresasActivas: emps.filter((e) => e.status === 'aprobada').length,
          colocados: posts.filter((p) => p.estado === 'Aceptada').length,
          padronTotal: padr.count,
          egresadosPorValidar: 0,
        });
      }
    } catch (err) {
      console.error('Error cargando métricas UTH:', err);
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
    <div className="min-h-[85vh] min-w-0 bg-canvas flex flex-col">
      <main className="min-w-0 w-full py-8 sm:py-10 flex-1">
        <Container size="console" className="space-y-6">
          {/* Franja compacta de sesión operativa y sincronización de métricas */}
          <Card tone="parchment" padding="sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <StatusPill tone="brand">
                  {user.rol === 'soporte_ti'
                    ? 'Soporte TI e Infraestructura'
                    : 'Dirección de Vinculación y Extensión'}
                </StatusPill>
                <span className="truncate text-caption text-ink-muted">{user.email}</span>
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
                      href="http://localhost:8080/admin/"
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
                      href="http://localhost:8080/api/v1/docs"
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

          {/* Alerta de notificación si aplica */}
          {notificacionExport && (
            <Alert
              tone={notificacionExport.tipo}
              title={notificacionExport.tipo === 'success' ? 'Reporte generado' : 'Aviso de exportación'}
            >
              {notificacionExport.mensaje}
            </Alert>
          )}

          {/* Tarjetas de Métricas en Vivo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              onClick={() => setTab('vacantes')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
            >
              <StatTile
                label="Vacantes por Auditar"
                value={loadingStats ? '…' : stats.vacantesPendientes}
                hint={`${stats.vacantesActivas} vacantes activas en bolsa`}
                tone={tab === 'vacantes' ? 'parchment' : 'canvas'}
              />
            </div>

            <div
              onClick={() => setTab('postulaciones')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
            >
              <StatTile
                label="Candidatos por Turnar"
                value={loadingStats ? '…' : stats.postulacionesPendientes}
                hint={`${stats.postulacionesTurnadas} enviados a empresas`}
                tone={tab === 'postulaciones' ? 'parchment' : 'canvas'}
              />
            </div>

            <div
              onClick={() => setTab('empresas')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
            >
              <StatTile
                label="Empresas en Convenio"
                value={loadingStats ? '…' : stats.empresasActivas}
                hint="Organizaciones activas en la región"
                tone={tab === 'empresas' ? 'parchment' : 'canvas'}
              />
            </div>

            <div
              onClick={() => setTab('reportes')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
            >
              <StatTile
                label="Colocaciones UTH"
                value={loadingStats ? '…' : stats.colocados}
                hint="Egresados contratados (CACEI)"
                tone={tab === 'reportes' ? 'parchment' : 'canvas'}
              />
            </div>
          </div>

          {/* Contenido Dinámico de la Pestaña Activa */}
          <div className="animate-fade-in">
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
        </Container>
      </main>
    </div>
  );
}
