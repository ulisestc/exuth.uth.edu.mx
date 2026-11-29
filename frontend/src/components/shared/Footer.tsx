import React from 'react';
import Link from 'next/link';
import { MapPin, Phone, Mail, ShieldCheck } from 'lucide-react';
import { UthLogo } from '../brand/UthLogo';

export const Footer = () => {
  return (
    <footer className="mt-auto border-t border-hairline bg-surface-soft text-ink">
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-5">
          {/* Identidad Institucional */}
          <div className="space-y-4 md:col-span-2">
            {/* Recuadro blanco oficial con área de protección ≥ 1X (12px) */}
            <Link
              href="/"
              aria-label="Inicio — Bolsa de Trabajo UTH"
              className="inline-flex items-center rounded-utility bg-canvas p-[var(--logo-horizontal-clearspace)] ring-1 ring-inset ring-hairline"
            >
              <UthLogo variant="horizontal" />
            </Link>
            <p className="max-w-sm text-caption leading-relaxed text-ink-muted">
              Organismo Público Descentralizado del Gobierno de Puebla. Vinculación profesional
              ética, tecnológica y de alto impacto para egresados y el sector productivo regional.
            </p>
            <div className="space-y-2 pt-1 text-caption text-ink-muted">
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>
                  Camino Real a San Mateo S/N, Santa Ana Xalmimilulco, Huejotzingo, Pue. C.P. 74169
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="size-4 shrink-0 text-primary" aria-hidden />
                <span>Tel: (227) 2 75 9300</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="size-4 shrink-0 text-primary" aria-hidden />
                <span>bolsa.trabajo@uth.edu.mx</span>
              </p>
            </div>
          </div>

          {/* Bolsa de Trabajo */}
          <div>
            <h2 className="mb-3 text-caption font-bold uppercase tracking-wider text-ink">
              Bolsa de Trabajo
            </h2>
            <ul className="space-y-2 text-caption text-ink-muted">
              <li>
                <Link href="/vacantes" className="hover:text-ink hover:underline">
                  Vacantes vigentes
                </Link>
              </li>
              <li>
                <Link href="/empresas" className="hover:text-ink hover:underline">
                  Directorio de empresas
                </Link>
              </li>
              <li>
                <Link href="/eventos" className="hover:text-ink hover:underline">
                  Ferias y reclutamientos
                </Link>
              </li>
              <li>
                <Link href="/registro?tipo=egresado" className="hover:text-ink hover:underline">
                  Registro de egresados
                </Link>
              </li>
              <li>
                <Link href="/registro?tipo=empresa" className="hover:text-ink hover:underline">
                  Alta de empresas
                </Link>
              </li>
            </ul>
          </div>

          {/* Portales */}
          <div>
            <h2 className="mb-3 text-caption font-bold uppercase tracking-wider text-ink">
              Ecosistema
            </h2>
            <ul className="space-y-2 text-caption text-ink-muted">
              <li>
                <Link href="/portal-egresado" className="hover:text-ink hover:underline">
                  Portal del Egresado
                </Link>
              </li>
              <li>
                <Link href="/portal-empresa" className="hover:text-ink hover:underline">
                  Portal de la Empresa
                </Link>
              </li>
              <li>
                <Link
                  href="/admin-uth"
                  className="inline-flex items-center gap-1.5 hover:text-ink hover:underline"
                >
                  <ShieldCheck className="size-3.5 text-ink-muted" aria-hidden />
                  <span>Consola Vinculación</span>
                </Link>
              </li>
              <li>
                <a
                  href="https://www.uth.edu.mx"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-ink hover:underline"
                >
                  Sitio Web Oficial UTH ↗
                </a>
              </li>
            </ul>
          </div>

          {/* Transparencia y Legal */}
          <div>
            <h2 className="mb-3 text-caption font-bold uppercase tracking-wider text-ink">
              Transparencia
            </h2>
            <ul className="space-y-2 text-caption text-ink-muted">
              <li>
                <Link href="/aviso-privacidad" className="hover:text-ink hover:underline">
                  Aviso de privacidad
                </Link>
              </li>
              <li>
                <Link href="/aviso-privacidad#terminos" className="hover:text-ink hover:underline">
                  Términos de servicio
                </Link>
              </li>
              <li>
                <Link href="/aviso-privacidad#fundamento" className="hover:text-ink hover:underline">
                  Marco normativo
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Fila Legal y Derechos */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-hairline pt-6 text-fine text-ink-muted sm:flex-row">
          <p>
            © {new Date().getFullYear()} Universidad Tecnológica de Huejotzingo. Todos los derechos
            reservados.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-brand" aria-hidden />
              <span>Plataforma institucional exuth.uth.edu.mx</span>
            </span>
            <Link
              href="/login?tipo=admin"
              className="font-bold text-ink-muted hover:text-ink hover:underline"
              title="Acceso reservado a personal universitario"
            >
              Acceso Institucional
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
