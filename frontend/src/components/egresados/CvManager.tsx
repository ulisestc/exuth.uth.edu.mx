'use client';

import React, { useState, useRef } from 'react';
import {
  FileText,
  UploadCloud,
  Trash2,
  RefreshCw,
  Loader2,
  FileCheck,
  ShieldCheck,
  Eye,
  Download,
} from 'lucide-react';
import {
  EgresadoProfile,
  uploadMiCv,
  deleteMiCv,
  downloadMiCv,
} from '@/lib/api';
import CvViewerModal from '@/components/shared/CvViewerModal';
import {
  Card,
  Button,
  Alert,
  StatusPill,
  Modal,
} from '@/components/ui';

interface CvManagerProps {
  profile: EgresadoProfile | null;
  token: string;
  onProfileUpdated: (updatedProfile: EgresadoProfile) => void;
  onOpenEditProfile?: () => void;
}

export function CvManager({ profile, token, onProfileUpdated, onOpenEditProfile }: CvManagerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [confirmDeleteCv, setConfirmDeleteCv] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasCv = Boolean(profile?.cv);

  const getFileDisplayName = (pathStr?: string | null, fallback = 'Curriculum_UTH.pdf') => {
    if (!pathStr) return '';
    try {
      const parts = pathStr.split('/');
      const rawName = parts[parts.length - 1];
      return decodeURIComponent(rawName);
    } catch {
      return fallback;
    }
  };

  const handleFileValidationAndUpload = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!profile) {
      setErrorMsg('Primero debes completar tu Ficha Académica (matrícula, CURP y carrera) antes de subir tu CV.');
      return;
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Solo se admite el Currículum Vitae en formato PDF (.pdf).');
      return;
    }

    const MAX_SIZE_MB = 5;
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setErrorMsg(`El archivo excede el tamaño máximo permitido de ${MAX_SIZE_MB} MB.`);
      return;
    }

    setIsUploading(true);
    try {
      const result = await uploadMiCv(token, file);
      if (result.success && result.profile) {
        onProfileUpdated(result.profile);
        setSuccessMsg(`Currículum Vitae "${file.name}" cargado y vinculado exitosamente a tu perfil UTH.`);
      } else {
        setErrorMsg(result.error || 'No se pudo cargar el archivo curricular.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error de conexión al cargar el CV.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileValidationAndUpload(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileValidationAndUpload(e.target.files[0]);
    }
  };

  const handleDownload = async () => {
    setErrorMsg(null);
    setIsDownloading(true);
    try {
      const filename = `CV_${profile?.matricula || 'Egresado_UTH'}.pdf`;
      const ok = await downloadMiCv(token, filename);
      if (!ok) {
        setErrorMsg('No se pudo descargar el archivo curricular.');
      }
    } catch {
      setErrorMsg('Error al descargar el archivo curricular.');
    } finally {
      setIsDownloading(false);
    }
  };

  const executeConfirmDelete = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsDeleting(true);

    try {
      const result = await deleteMiCv(token);
      if (result.success) {
        if (profile) {
          onProfileUpdated({ ...profile, cv: null });
        }
        setSuccessMsg('Currículum Vitae eliminado correctamente.');
        setConfirmDeleteCv(false);
      } else {
        setErrorMsg(result.error || 'No se pudo eliminar el archivo.');
        setConfirmDeleteCv(false);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error de conexión al eliminar el archivo.');
      setConfirmDeleteCv(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card id="seccion-cv" padding="lg" className="space-y-6 scroll-mt-6">
      {/* Encabezado de la sección */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-divider pb-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-fine font-semibold text-primary uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" />
            Documento Único en Plataforma
          </div>
          <h2 className="text-tagline text-ink">
            Currículum Vitae en Formato PDF
          </h2>
          <p className="text-caption text-ink-muted">
            Sube tu Currículum Vitae actualizado en formato PDF (máximo 5 MB). Es el único documento requerido en la plataforma para postularte a las vacantes.
          </p>
        </div>

        <div className="shrink-0 flex flex-wrap items-center gap-2">
          {hasCv ? (
            <StatusPill tone="success" dot>
              CV Activo
            </StatusPill>
          ) : (
            <StatusPill tone="warn" dot>
              CV Pendiente
            </StatusPill>
          )}
        </div>
      </div>

      {!profile && (
        <Alert tone="warning" title="Ficha Académica Requerida">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              Para subir tu Currículum Vitae en PDF, primero necesitas completar tu Ficha Académica (matrícula, CURP y carrera).
            </span>
            {onOpenEditProfile && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onOpenEditProfile}
                className="shrink-0"
              >
                Completar Ficha Académica
              </Button>
            )}
          </div>
        </Alert>
      )}

      {errorMsg && (
        <Alert tone="danger" onDismiss={() => setErrorMsg(null)}>
          {errorMsg}
        </Alert>
      )}

      {successMsg && (
        <Alert tone="success" onDismiss={() => setSuccessMsg(null)}>
          {successMsg}
        </Alert>
      )}

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleInputChange}
        accept=".pdf,application/pdf"
        className="hidden"
      />

      {hasCv ? (
        <div className="p-5 rounded-xl border border-brand/35 bg-primary-tint flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-canvas border border-hairline flex items-center justify-center text-primary shrink-0">
              <FileCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-caption font-semibold text-ink break-all">
                  {getFileDisplayName(profile?.cv, 'Curriculum_UTH.pdf')}
                </span>
                <StatusPill tone="success">CV OFICIAL CARGADO</StatusPill>
              </div>
              <p className="text-caption text-ink-muted flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />
                Currículum Vitae protegido y listo para postularse a cualquier vacante.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="wine"
              size="sm"
              onClick={() => setViewerOpen(true)}
              leftIcon={<Eye className="w-3.5 h-3.5 text-gold" />}
            >
              Ver en Línea
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDownload}
              loading={isDownloading}
              leftIcon={<Download className="w-3.5 h-3.5 text-primary" />}
            >
              Descargar
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              loading={isUploading}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Reemplazar
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDeleteCv(true)}
              loading={isDeleting}
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              className="text-danger hover:bg-danger-tint"
            >
              Eliminar
            </Button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center transition-colors cursor-pointer flex flex-col items-center justify-center space-y-4 ${
            isDragging
              ? 'border-primary bg-primary-tint'
              : 'border-hairline hover:border-primary bg-parchment/50 hover:bg-parchment'
          }`}
        >
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
              isDragging ? 'bg-primary text-white' : 'bg-canvas border border-hairline text-primary'
            }`}
          >
            {isUploading ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <UploadCloud className="w-6 h-6" />
            )}
          </div>

          <div className="space-y-1 max-w-md">
            <p className="text-caption font-semibold text-ink">
              {isUploading
                ? 'Subiendo y verificando documento...'
                : 'Arrastra y suelta tu Currículum Vitae (CV) aquí o haz clic para examinar'}
            </p>
            <p className="text-caption text-ink-muted">
              Formato obligatorio: <strong className="text-ink">PDF (.pdf)</strong> · Tamaño máximo:{' '}
              <strong className="text-ink">5 MB</strong>
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={isUploading}
            leftIcon={<FileText className="w-3.5 h-3.5" />}
            className="pointer-events-none"
          >
            Seleccionar CV en PDF
          </Button>
        </div>
      )}

      {/* Modal de Confirmación de Eliminación */}
      <Modal
        open={confirmDeleteCv}
        onClose={() => !isDeleting && setConfirmDeleteCv(false)}
        size="sm"
        eyebrow="Confirmación de Currículum"
        title="¿Eliminar Currículum Vitae?"
        description="No podrás postularte a vacantes hasta que subas un nuevo archivo PDF."
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDeleteCv(false)}
              disabled={isDeleting}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={isDeleting}
              onClick={executeConfirmDelete}
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Sí, Eliminar
            </Button>
          </>
        }
      >
        <p className="text-caption text-ink-muted">
          Esta acción removerá el archivo PDF de tu Currículum Vitae en el portal UTH.
        </p>
      </Modal>

      {/* Modal Visor PDF en línea */}
      {viewerOpen && (
        <CvViewerModal
          isOpen={true}
          onClose={() => setViewerOpen(false)}
          candidatoNombre={`Matrícula ${profile?.matricula || 'UTH'}`}
          matricula={profile?.matricula}
          token={token}
          isOwnProfile={true}
        />
      )}
    </Card>
  );
}
