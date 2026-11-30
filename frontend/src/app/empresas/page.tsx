import React from 'react';
import Link from 'next/link';
import { fetchPublicEmpresas, fetchGiros, fetchSectores } from '@/lib/api';
import { requireServerAccessToken } from '@/lib/server-auth';
import {
  Building2,
  ArrowLeft,
  Search,
  MapPin,
  Mail,
  Phone,
  ExternalLink,
  Briefcase,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import {
  Container,
  PageHeader,
  Card,
  Field,
  Input,
  Select,
  Button,
  ButtonLink,
  Tag,
  StatusPill,
  EmptyState,
} from '@/components/ui';
import { ErrorRetryState } from '@/components/shared/ErrorRetryState';

interface EmpresasPageProps {
  searchParams: Promise<{
    search?: string;
    giro?: string;
    sector?: string;
  }>;
}

export const metadata = {
  title: 'Directorio de Empresas Vinculadas | Bolsa de Trabajo UTH',
  description:
    'Conoce a las empresas y organizaciones en convenio con la Universidad Tecnológica de Huejotzingo que ofrecen oportunidades de estadías y empleo.',
};

export default async function EmpresasPage({ searchParams }: EmpresasPageProps) {
  const token = await requireServerAccessToken('/empresas');
  const resolvedParams = await searchParams;
  const search = resolvedParams.search || '';
  const giro = resolvedParams.giro || '';
  const sector = resolvedParams.sector || '';

  let empresas: Awaited<ReturnType<typeof fetchPublicEmpresas>> = [];
  let giros: Awaited<ReturnType<typeof fetchGiros>> = [];
  let sectores: Awaited<ReturnType<typeof fetchSectores>> = [];
  let hasLoadError = false;

  try {
    [empresas, giros, sectores] = await Promise.all([
      fetchPublicEmpresas(search, giro, sector, token),
      fetchGiros(),
      fetchSectores(),
    ]);
  } catch {
    hasLoadError = true;
  }

  return (
    <div className="py-10 sm:py-14 space-y-8">
      <Container size="console">
        {/* Migas de pan */}
        <div className="flex items-center gap-2 text-caption text-ink-64 mb-6">
          <Link href="/" className="hover:text-ink flex items-center gap-1.5 transition-colors font-medium">
            <ArrowLeft className="size-3.5" />
            <span>Inicio</span>
          </Link>
          <span>/</span>
          <span className="text-ink font-medium">Empresas Vinculadas</span>
        </div>

        {/* Encabezado */}
        <PageHeader
          eyebrow="Sector Productivo en Alianza"
          title="Directorio de Empresas Vinculadas"
          description="Organizaciones con convenios vigentes para estadías profesionales y contratación de egresados de la Universidad Tecnológica de Huejotzingo."
          actions={
            <div className="rounded-card bg-parchment px-5 py-3 text-center sm:text-right">
              <span className="block text-display-md text-ink font-semibold tabular-nums">
                {empresas.length}
              </span>
              <span className="text-fine text-ink-64 uppercase tracking-wider">
                Empresas aliadas
              </span>
            </div>
          }
        />

        {/* Buscador y Filtros de Giro y Sector */}
        <Card padded className="mt-8 bg-canvas">
          <form method="GET" action="/empresas" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field label="Buscar organización o localidad" id="empresas-search">
                <Input
                  id="empresas-search"
                  type="search"
                  name="search"
                  defaultValue={search}
                  placeholder="Nombre comercial, ciudad o estado…"
                  leading={<Search className="size-4" />}
                />
              </Field>

              <Field label="Giro empresarial" id="empresas-giro">
                <Select id="empresas-giro" name="giro" defaultValue={giro}>
                  <option value="">Todos los giros</option>
                  {giros.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nombre}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Sector productivo" id="empresas-sector">
                <Select id="empresas-sector" name="sector" defaultValue={sector}>
                  <option value="">Todos los sectores</option>
                  {sectores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              {(search || giro || sector) && (
                <ButtonLink href="/empresas" variant="secondary" size="sm">
                  Limpiar filtros
                </ButtonLink>
              )}
              <Button type="submit" variant="primary" size="sm">
                Aplicar filtros
              </Button>
            </div>
          </form>
        </Card>

        {/* Listado de Empresas */}
        <div className="mt-8">
          {hasLoadError ? (
            <ErrorRetryState
              title="No se pudo cargar el directorio de empresas"
              description="Ocurrió un problema al consultar las organizaciones vinculadas. Intenta nuevamente."
            />
          ) : empresas.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {empresas.map((emp) => (
                <Card
                  key={emp.id}
                  padded
                  className="flex flex-col justify-between hover:ring-ink-48 transition-all bg-canvas"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="size-14 rounded-card bg-parchment p-2 ring-1 ring-hairline flex items-center justify-center overflow-hidden shrink-0">
                        <Building2 className="size-6 text-ink-48" />
                      </div>

                      <StatusPill tone="success">Convenio UTH</StatusPill>
                    </div>

                    <div>
                      <h3 className="text-body-strong text-ink">{emp.nombre}</h3>
                      {(emp.giro || emp.sector) && (
                        <p className="text-caption text-ink-64 mt-0.5">
                          {[emp.giro, emp.sector].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 text-caption text-ink-64 pt-2 border-t border-divider">
                      {(emp.ciudad || emp.estado) && (
                        <p className="flex items-start gap-1.5 line-clamp-2">
                          <MapPin className="size-3.5 text-ink-48 shrink-0 mt-0.5" />
                          <span>{[emp.ciudad, emp.estado].filter(Boolean).join(', ')}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-divider flex items-center justify-between">
                    <ButtonLink
                      href={`/empresas/${emp.id}`}
                      variant="secondary"
                      size="sm"
                      fullWidth
                      iconRight={<ArrowRight className="size-3.5" />}
                    >
                      Ver perfil y vacantes
                    </ButtonLink>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card padded>
              <EmptyState
                icon={Building2}
                title="No se encontraron organizaciones"
                description="Intenta con otro término de búsqueda o restablece los filtros para ver todas las empresas vinculadas."
                action={
                  <ButtonLink href="/empresas" variant="primary" size="sm">
                    Ver todas las empresas
                  </ButtonLink>
                }
              />
            </Card>
          )}
        </div>
      </Container>
    </div>
  );
}
