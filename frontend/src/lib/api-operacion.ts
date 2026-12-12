const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1';

export async function abrirFormatoVacantePdf(
  accessToken: string,
  vacanteId: number
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/vacantes/${vacanteId}/formato-pdf/`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errData.detail || 'No se pudo generar el formato oficial en PDF.',
      };
    }

    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const popup = window.open(blobUrl, '_blank', 'noopener,noreferrer');

    if (!popup) {
      const contentDisposition = res.headers.get('content-disposition');
      let filename = `Formato_Vacante_${vacanteId}.pdf`;
      if (contentDisposition && contentDisposition.includes('filename=')) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    window.setTimeout(() => {
      window.URL.revokeObjectURL(blobUrl);
    }, 60_000);

    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error de conexión al generar el PDF.';
    return { success: false, error: message };
  }
}
