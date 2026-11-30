'use client';

import React, { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Card, Button } from '@/components/ui';

export interface ErrorRetryStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retrying?: boolean;
}

/**
 * Estado de error explícito con botón de reintento para sustituir listas vacías silenciosas.
 * - Si recibe `onRetry` (Client Component), ejecuta la recarga directa.
 * - Si no recibe `onRetry` (Server Component), ejecuta `router.refresh()`.
 */
export const ErrorRetryState: React.FC<ErrorRetryStateProps> = ({
  title = 'No se pudo cargar la información',
  description = 'Ocurrió un problema de conexión con el servidor institucional. Intenta nuevamente en unos segundos.',
  onRetry,
  retrying = false,
}) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const busy = retrying || isPending;

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    } else {
      startTransition(() => {
        router.refresh();
      });
    }
  };

  return (
    <Card padded className="bg-canvas">
      <div
        role="alert"
        className="flex flex-col items-center px-4 py-10 text-center space-y-4"
      >
        <div className="flex size-12 items-center justify-center rounded-full bg-danger-tint text-danger">
          <AlertCircle className="size-6" aria-hidden />
        </div>
        <div className="space-y-1 max-w-md">
          <h3 className="text-body font-bold text-ink">{title}</h3>
          <p className="text-caption text-ink-muted">{description}</p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          loading={busy}
          icon={<RefreshCw className="size-4" />}
          onClick={handleRetry}
        >
          Reintentar carga
        </Button>
      </div>
    </Card>
  );
};
