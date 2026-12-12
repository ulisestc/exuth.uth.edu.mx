import type { EgresadoProfile, EmpresaListItem, EventoItem } from './api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1';

function extractApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback;
  const obj = data as Record<string, unknown>;
  if (typeof obj.detail === 'string' && obj.detail.trim()) return obj.detail;
  if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
  for (const val of Object.values(obj)) {
    if (typeof val === 'string' && val.trim()) return val;
    if (Array.isArray(val) && typeof val[0] === 'string' && val[0].trim()) return val[0];
  }
  return fallback;
}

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
        error: extractApiError(errData, 'No se pudo generar el formato oficial en PDF.'),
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

/* ─────────────────────────────────────────────────────────────
 * Operación manual en Eventos (#17)
 * ──────────────────────────────────────────────────────────── */

export interface EventoContadores {
  empresas: number;
  vacantes: number;
  postulaciones: number;
  colocaciones: number;
}

export interface EventoEmpresaOperacion {
  id: number;
  nombre: string;
  ciudad?: string;
  estado?: string;
  tipo_empresa?: string;
  giro_nombre?: string;
  sector_nombre?: string;
  correo_contacto: string;
  telefono_oficina?: string | null;
  telefono_celular?: string | null;
  nombre_contacto: string;
  cargo_contacto: string;
  status: string;
}

export interface EventoVacanteOperacion {
  id: number;
  clave_vacante: string;
  folio_fol?: number | null;
  titulo: string;
  empresa: number;
  empresa_nombre: string;
  area_estudio: number;
  area_estudio_nombre: string;
  nivel_estudios: 'TSU' | 'ING_LIC' | 'MTRIA';
  modalidad: string;
  tipo_contratacion: string;
  num_candidatos: number;
  status: string;
  origen: string;
  fecha_registro: string;
  num_postulaciones: number;
}

export interface EventoPostulacionOperacion {
  id: number;
  vacante: number;
  vacante_titulo: string;
  vacante_clave: string;
  empresa_nombre: string;
  egresado: number;
  egresado_nombre: string;
  egresado_matricula: string;
  egresado_folio?: number | null;
  egresado_carrera: string;
  estado: string;
  tiene_cv: boolean;
  notas_uth?: string | null;
  fecha_postulacion: string;
  registrada_manual_por?: number | null;
  registrada_manual_por_email?: string | null;
  ya_colocado: boolean;
}

export interface EventoColocacionOperacion {
  id: number;
  egresado: number;
  egresado_nombre: string;
  egresado_matricula: string;
  egresado_folio?: number | null;
  egresado_carrera: string;
  vacante: number | null;
  vacante_titulo: string;
  vacante_clave?: string | null;
  empresa_nombre: string;
  fecha_colocacion: string;
  observaciones?: string | null;
  registrado_por_email?: string | null;
}

export interface EventoOperacionDetalle {
  evento: EventoItem;
  contadores: EventoContadores;
  empresas: EventoEmpresaOperacion[];
  vacantes: EventoVacanteOperacion[];
  postulaciones: EventoPostulacionOperacion[];
  colocaciones: EventoColocacionOperacion[];
}

export async function fetchEventosResumenOperacion(
  accessToken: string
): Promise<Record<string, EventoContadores>> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/resumen-operacion/`, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return {};
    const data = (await res.json()) as Record<string, EventoContadores>;
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

export async function fetchEventoOperacion(
  accessToken: string,
  eventoId: number
): Promise<{ success: boolean; data?: EventoOperacionDetalle; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventoId}/operacion/`, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        error: extractApiError(data, 'No se pudo cargar la operación del evento.'),
      };
    }
    return { success: true, data: data as EventoOperacionDetalle };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error de conexión.',
    };
  }
}

export async function fetchEmpresasOperacion(accessToken: string): Promise<EmpresaListItem[]> {
  try {
    const all: EmpresaListItem[] = [];
    let nextUrl: string | null = `${API_BASE_URL}/profiles/empresas/`;
    while (nextUrl) {
      const res: Response = await fetch(nextUrl, {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!res.ok) break;
      const data = await res.json();
      if (Array.isArray(data)) {
        return data as EmpresaListItem[];
      }
      if (Array.isArray(data?.results)) {
        all.push(...(data.results as EmpresaListItem[]));
      }
      nextUrl = typeof data?.next === 'string' ? data.next : null;
    }
    return all;
  } catch {
    return [];
  }
}

export async function buscarEgresadosOperacion(
  accessToken: string,
  search: string
): Promise<{ success: boolean; data: EgresadoProfile[]; error?: string }> {
  try {
    const params = new URLSearchParams();
    if (search.trim()) params.append('search', search.trim());
    const url = `${API_BASE_URL}/profiles/egresados/${params.toString() ? `?${params.toString()}` : ''}`;
    const res = await fetch(url, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        data: [],
        error: extractApiError(data, 'No se pudo buscar egresados.'),
      };
    }
    const lista = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [];
    return { success: true, data: lista as EgresadoProfile[] };
  } catch (error: unknown) {
    return {
      success: false,
      data: [],
      error: error instanceof Error ? error.message : 'Error de conexión al buscar egresados.',
    };
  }
}

export async function vincularEmpresaEvento(
  accessToken: string,
  eventoId: number,
  empresaId: number
): Promise<{ success: boolean; detail?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventoId}/empresas/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ empresa_id: empresaId }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, error: extractApiError(data, 'No se pudo vincular la empresa.') };
    }
    return { success: true, detail: data?.detail };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'Error de conexión.' };
  }
}

export async function altaRapidaEmpresaEvento(
  accessToken: string,
  eventoId: number,
  payload: {
    nombre: string;
    correo_contacto: string;
    domicilio: string;
    ciudad?: string;
    estado?: string;
    telefono_oficina?: string;
    actividad_de_la_empresa: string;
    tipo_empresa?: string;
    giro: number;
    sector: number;
    nombre_contacto: string;
    cargo_contacto: string;
  }
): Promise<{ success: boolean; detail?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventoId}/empresas/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ crear_nueva: true, ...payload }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, error: extractApiError(data, 'No se pudo registrar la empresa.') };
    }
    return { success: true, detail: data?.detail };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'Error de conexión.' };
  }
}

export async function crearVacanteEvento(
  accessToken: string,
  eventoId: number,
  payload: {
    empresa: number;
    titulo: string;
    area_estudio: number;
    nivel_estudios: 'TSU' | 'ING_LIC' | 'MTRIA';
    modalidad: 'presencial' | 'home_office' | 'hibrido';
    tipo_contratacion: 'tiempo_completo' | 'indeterminado' | 'temporal' | 'medio_tiempo';
    num_candidatos: number;
    sueldo_minimo?: string;
    sueldo_maximo?: string;
    horario_trabajo?: string;
  }
): Promise<{ success: boolean; detail?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventoId}/vacantes/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, error: extractApiError(data, 'No se pudo registrar la vacante.') };
    }
    return { success: true, detail: data?.detail };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'Error de conexión.' };
  }
}

export async function registrarPostulacionEvento(
  accessToken: string,
  eventoId: number,
  payload: { vacante: number; egresado: number; notas_uth?: string }
): Promise<{ success: boolean; detail?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventoId}/postulaciones/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, error: extractApiError(data, 'No se pudo registrar la postulación.') };
    }
    return { success: true, detail: data?.detail };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'Error de conexión.' };
  }
}

export async function confirmarContratadoEvento(
  accessToken: string,
  eventoId: number,
  payload: { postulacion_id?: number; vacante?: number; egresado?: number; observaciones?: string }
): Promise<{ success: boolean; detail?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventoId}/confirmar-contratado/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, error: extractApiError(data, 'No se pudo confirmar la contratación.') };
    }
    return { success: true, detail: data?.detail };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'Error de conexión.' };
  }
}

/* ─────────────────────────────────────────────────────────────
 * Reportes Oficiales BT y Metas Mensuales (#19)
 * ──────────────────────────────────────────────────────────── */

export type OrigenBt = 'todos' | 'bolsa' | 'evento';

export interface IndicadoresNivelBt {
  vacantes_registradas: number[];
  vacantes_nuevas: number[];
  postulantes: number[];
  colocados: number[];
}

export interface ResumenBtAnual {
  anio: number;
  origen: OrigenBt;
  meses: string[];
  meses_largos: string[];
  indicadores: {
    MTRIA: IndicadoresNivelBt;
    TSU: IndicadoresNivelBt;
    ING_LIC: IndicadoresNivelBt;
  };
  totales: {
    colocados_mes: number[];
    colocados_anual: number;
    metas_mes: number[];
    meta_anual: number;
    avance_mes: number[];
    avance_anual: number;
  };
}

export interface MetaMesItem {
  mes: number;
  meta: number;
}

export interface MetasAnioResponse {
  anio: number;
  metas: MetaMesItem[];
  meta_anual: number;
}

export async function fetchResumenBtAnual(
  accessToken: string,
  anio: number,
  origen: OrigenBt
): Promise<{ success: boolean; data?: ResumenBtAnual; error?: string }> {
  try {
    const params = new URLSearchParams({
      anio: String(anio),
      origen,
    });
    const res = await fetch(`${API_BASE_URL}/reports/resumen-bt/?${params.toString()}`, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        error: extractApiError(data, 'No se pudo cargar la matriz mensual oficial BT.'),
      };
    }
    return { success: true, data: data as ResumenBtAnual };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error de conexión al cargar resumen BT.',
    };
  }
}

export async function descargarExcelBtAnual(
  accessToken: string,
  anio: number,
  origen: OrigenBt
): Promise<{ success: boolean; filename?: string; error?: string }> {
  try {
    const params = new URLSearchParams({
      anio: String(anio),
      origen,
    });
    const res = await fetch(`${API_BASE_URL}/reports/colocados-anual-excel/?${params.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      return {
        success: false,
        error: extractApiError(errData, 'No se pudo generar el Excel oficial BT.'),
      };
    }
    const blob = await res.blob();
    const contentDisposition = res.headers.get('content-disposition');
    let filename = `COLOCADOS_BT_DE_${anio}.xlsx`;
    if (contentDisposition && contentDisposition.includes('filename=')) {
      const match = contentDisposition.match(/filename="?([^"]+)"?/);
      if (match && match[1]) filename = match[1];
    }
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
    return { success: true, filename };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error de conexión al descargar el Excel.',
    };
  }
}

export async function fetchMetasColocacion(
  accessToken: string,
  anio: number
): Promise<{ success: boolean; data?: MetasAnioResponse; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/reports/metas/?anio=${anio}`, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        error: extractApiError(data, 'No se pudieron consultar las metas mensuales.'),
      };
    }
    return { success: true, data: data as MetasAnioResponse };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error de conexión al consultar metas.',
    };
  }
}

export async function guardarMetasColocacion(
  accessToken: string,
  anio: number,
  metas: MetaMesItem[]
): Promise<{ success: boolean; data?: MetasAnioResponse; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/reports/metas/?anio=${anio}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ anio, metas }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        error: extractApiError(data, 'No se pudieron guardar las metas mensuales.'),
      };
    }
    return { success: true, data: data as MetasAnioResponse };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error de conexión al guardar metas.',
    };
  }
}
