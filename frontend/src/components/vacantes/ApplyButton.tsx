'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import {
  fetchMisPostulaciones,
  crearPostulacion,
  Postulacion,
  fetchMiPerfilEgresado,
  EgresadoProfile,
  uploadMiCv,
} from '@/lib/api';
import CvViewerModal from '@/components/shared/CvViewerModal';
import {
  Send,
  CheckCircle2,
  Lock,
  Loader2,
  ArrowRight,
  FileText,
  UploadCloud,
  Eye,
} from 'lucide-react';
import {
  Button,
  ButtonLink,
  Modal,
  Alert,
  StatusPill,
} from '@/components/ui';

interface ApplyButtonProps {
  vacanteId: number;
  vacanteTitulo: string;
  empresaNombre?: string;
  documentosRequeridos?: string;
}

export const ApplyButton: React.FC<ApplyButtonProps> = ({
  vacanteId,
  vacanteTitulo,
  empresaNombre = 'Empresa UTH',
  documentosRequeridos,
}) => {
  const { user, accessToken, isAuthenticated, isLoading: authLoading } = useAuth();

  const [isApplied, setIsApplied] = useState(false);
  const [applicationData, setApplicationData] = useState<Postulacion | null>(null);
  const [profile, setProfile] = useState<EgresadoProfile | null>(null);
  const [newlyUploadedCv, setNewlyUploadedCv] = useState<string | null>(null);

  const [isChecking, setIsChecking] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingCv, setIsUploadingCv] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);

  const cvInputRef = useRef<HTMLInputElement>(null);

  const getFileDisplayName = (pathStr?: string | null, fallback = 'Curriculum_UTH.pdf') => {
    if (!pathStr) return '';
    try {
      const parts = pathStr.split('/');
      return decodeURIComponent(parts[parts.length - 1]);
    } catch {
      return fallback;
    }
  };

  useEffect(() => {
    async function checkExistingApplicationAndProfile() {
      if (authLoading) return;

      if (isAuthenticated && user?.rol === 'egresado' && accessToken) {
        try {
          const [misPostulaciones, miPerfil] = await Promise.all([
            fetchMisPostulaciones(accessToken),
            fetchMiPerfilEgresado(accessToken),
          ]);
          setProfile(miPerfil);
          const found = misPostulaciones.find((p) => p.vacante === vacanteId);
          if (found) {
            setIsApplied(true);
            setApplicationData(found);
          }
        } catch (err) {
          console.error('Error checking existing application:', err);
        }
      }
      setIsChecking(false);
    }

    checkExistingApplicationAndProfile();
  }, [authLoading, isAuthenticated, user, accessToken, vacanteId]);

  const handleCvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!accessToken || !e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setErrorMsg(null);
    setUploadSuccessMsg(null);

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('El Currículum Vitae debe estar en formato PDF (.pdf).');
      return;
    }

    setIsUploadingCv(true);
    const res = await uploadMiCv(accessToken, file);
    setIsUploadingCv(false);
    if (cvInputRef.current) cvInputRef.current.value = '';

    if (res.success && res.profile) {
      setProfile(res.profile);
      setNewlyUploadedCv(file.name);
      setUploadSuccessMsg(`Currículum Vitae "${file.name}" subido y listo para enviar.`);
    } else {
      setErrorMsg(res.error || 'No se pudo subir el archivo de CV.');
    }
  };

  const handleApply = async () => {
    if (!accessToken) return;
    if (!profile?.cv) {
      setErrorMsg('Debes adjuntar tu Currículum Vitae (CV) en formato PDF antes de poder postularte.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const result = await crearPostulacion(vacanteId, accessToken);

    setIsSubmitting(false);

    if (result.success && result.data) {
      setIsApplied(true);
      setApplicationData(result.data);
      setShowModal(false);
      setSuccessMsg('Postulación enviada exitosamente con tu Currículum Vitae en PDF.');
    } else {
      setErrorMsg(result.error || 'Ocurrió un error al enviar tu postulación.');
    }
  };

  const getEstadoLabel = (estado?: string) => {
    switch (estado) {
      case 'revision_uth':
        return 'En Revisión por UTH';
      case 'enviada_empresa':
        return 'Enviada a Empresa';
      case 'Aceptada':
        return 'Postulación Aceptada';
      case 'Rechazada':
        return 'Proceso Concluido';
      case 'rechazada_uth':
        return 'No cubre perfil UTH';
      default:
        return 'Postulado';
    }
  };

  if (authLoading || isChecking) {
    return (
      <div className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-caption font-medium text-ink-64 bg-parchment rounded-full">
        <Loader2 className="size-4 animate-spin text-primary" />
        Verificando estado…
      </div>
    );
  }

  // 1. Caso: Usuario No Autenticado
  if (!isAuthenticated || !user) {
    return (
      <ButtonLink
        href={`/login?redirect=/vacantes/${vacanteId}`}
        variant="primary"
        size="lg"
      >
        <Send className="size-4" />
        Postularme a esta Vacante
      </ButtonLink>
    );
  }

  // 2. Caso: Rol Empresa o Administrador
  if (user.rol !== 'egresado') {
    return (
      <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-parchment text-caption font-medium text-ink-64">
        <Lock className="size-3.5" />
        Postulación exclusiva para Egresados UTH
      </div>
    );
  }

  // 3. Caso: Egresado Ya Postulado
  if (isApplied) {
    return (
      <div className="space-y-3">
        {successMsg && (
          <Alert tone="success">
            {successMsg}
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="success">
            Postulado · {getEstadoLabel(applicationData?.estado)}
          </StatusPill>
          <span className="text-fine text-ink-64">
            Documento enviado: Currículum Vitae (PDF)
          </span>
        </div>
        <div>
          <Link
            href="/portal-egresado"
            className="inline-flex items-center gap-1 text-caption font-semibold text-primary hover:underline"
          >
            Ver estatus en mi portal
            <ArrowRight className="size-3" />
          </Link>
        </div>
      </div>
    );
  }

  // 3.5. Caso: Cuenta de Egresado Inactiva en Bolsa (Contratado / Vigencia 6m / Suspendida)
  if (profile && profile.activo_bolsa === false) {
    const esColocado = profile.motivo_inactividad === 'colocado';
    return (
      <div className="space-y-2.5 max-w-md">
        <Alert
          tone={esColocado ? 'success' : 'warning'}
          title={
            esColocado
              ? '¡Felicitaciones por tu contratación! · Cuenta Inactiva'
              : profile.motivo_inactividad === 'vencimiento'
              ? 'Vigencia de 6 meses concluida · Cuenta Inactiva'
              : 'Cuenta Inactiva para Postulaciones'
          }
        >
          <span>
            {esColocado
              ? 'Derivado de tu contratación registrada en la Bolsa de Trabajo UTH, tu cuenta se encuentra temporalmente inactiva para nuevas postulaciones.'
              : profile.motivo_inactividad === 'vencimiento'
              ? 'Tu periodo de vigencia de 6 meses ha concluido y no es posible registrar nuevas postulaciones.'
              : 'Tu cuenta se encuentra actualmente inactiva para registrar nuevas postulaciones.'}{' '}
            En caso de requerir reactivarla, contacta a la Dirección de Vinculación UTH (<a href="mailto:bolsadetrabajo@uth.edu.mx" className="font-semibold underline">bolsadetrabajo@uth.edu.mx</a>).
          </span>
        </Alert>
      </div>
    );
  }

  const hasCv = Boolean(profile?.cv);

  // 4. Caso: Egresado Disponible para Postularse
  return (
    <>
      <Button
        type="button"
        variant="primary"
        size="lg"
        onClick={() => {
          setErrorMsg(null);
          setUploadSuccessMsg(null);
          setShowModal(true);
        }}
      >
        <Send className="size-4" />
        Postularme a esta vacante
      </Button>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        size="lg"
        title="Confirmar postulación con tu CV"
        description={
          <>
            Puesto: <strong className="text-ink">{vacanteTitulo}</strong> en{' '}
            <strong className="text-ink">{empresaNombre}</strong>.
          </>
        }
        footer={
          <>
            <Button
              type="button"
              variant="pearl"
              size="md"
              disabled={isSubmitting}
              onClick={() => setShowModal(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={isSubmitting}
              disabled={isSubmitting || !hasCv}
              onClick={handleApply}
            >
              <Send className="size-4" />
              Confirmar y enviar CV
            </Button>
          </>
        }
      >
        <input
          type="file"
          ref={cvInputRef}
          onChange={handleCvUpload}
          accept=".pdf,application/pdf"
          className="hidden"
        />

        <div className="space-y-5">
          {uploadSuccessMsg && (
            <Alert tone="success">
              {uploadSuccessMsg}
            </Alert>
          )}

          {errorMsg && (
            <Alert tone="danger">
              {errorMsg}
            </Alert>
          )}

          {/* Currículum Vitae Obligatorio */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-caption font-semibold uppercase tracking-wider text-ink">
                Currículum Vitae en PDF (Obligatorio)
              </span>
              {hasCv && (
                <StatusPill tone="success">
                  {newlyUploadedCv ? 'Recién subido' : 'Listo en perfil'}
                </StatusPill>
              )}
            </div>

            <div
              className={`p-4 rounded-card ring-1 ring-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                hasCv
                  ? 'bg-primary-tint/40 ring-primary/30'
                  : 'bg-danger-tint ring-danger/30'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`size-9 rounded-field flex items-center justify-center shrink-0 mt-0.5 ${
                    hasCv ? 'bg-primary text-white' : 'bg-danger text-white'
                  }`}
                >
                  {hasCv ? <CheckCircle2 className="size-5" /> : <FileText className="size-5" />}
                </div>
                <div className="text-caption space-y-0.5 min-w-0">
                  <p className="font-semibold text-ink break-all">
                    {hasCv
                      ? newlyUploadedCv || getFileDisplayName(profile?.cv, `CV_${profile?.matricula}.pdf`)
                      : 'Sin Currículum Vitae cargado'}
                  </p>
                  <p className="text-fine text-ink-64">
                    {hasCv
                      ? 'Este archivo PDF será compartido para revisión de Vinculación UTH y la empresa.'
                      : 'Es obligatorio subir tu CV en formato PDF para poder postularte.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                {hasCv && (
                  <Button
                    type="button"
                    variant="pearl"
                    size="sm"
                    onClick={() => setPreviewOpen(true)}
                  >
                    <Eye className="size-3.5" />
                    Ver PDF
                  </Button>
                )}
                <Button
                  type="button"
                  variant={hasCv ? 'pearl' : 'primary'}
                  size="sm"
                  loading={isUploadingCv}
                  onClick={() => cvInputRef.current?.click()}
                >
                  <UploadCloud className="size-3.5" />
                  {hasCv ? 'Reemplazar' : 'Subir CV (PDF)'}
                </Button>
              </div>
            </div>
          </div>

          {/* Nota informativa sobre papelería adicional requerida en entrevista */}
          {documentosRequeridos && (
            <Alert tone="info" title="Papelería solicitada para entrevista / contratación:">
              <p className="mt-0.5 font-medium text-ink">{documentosRequeridos}</p>
              <p className="mt-1 text-fine text-ink-64">
                En la plataforma únicamente se envía tu Currículum Vitae en PDF. La documentación adicional se entrega directamente a la empresa durante el proceso de entrevista o contratación.
              </p>
            </Alert>
          )}

          {/* Resumen */}
          <div className="p-4 rounded-card bg-parchment text-caption text-ink-64 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-ink">Documento a enviar: </span>
              <span>{hasCv ? 'Currículum Vitae en PDF' : 'Pendiente de subir CV'}</span>
            </div>
            <StatusPill tone="warning">
              Estatus inicial: En Revisión por UTH
            </StatusPill>
          </div>
        </div>
      </Modal>

      {/* Visor de PDF */}
      {previewOpen && accessToken && (
        <CvViewerModal
          isOpen={true}
          onClose={() => setPreviewOpen(false)}
          candidatoNombre={`${user.nombres} ${user.apellido_paterno}`}
          matricula={profile?.matricula}
          token={accessToken}
          isOwnProfile={true}
        />
      )}
    </>
  );
};
