'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Loader2, Target } from 'lucide-react';
import {
  OrigenBt,
  ResumenBtAnual,
  descargarExcelBtAnual,
  fetchResumenBtAnual,
  guardarMetasColocacion,
} from '@/lib/api-operacion';
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Modal,
  ScrollTable,
  Select,
  Tag,
} from '@/components/ui';
import { ErrorRetryState } from '@/components/shared/ErrorRetryState';

interface MatrizBtAnualCardProps {
  token: string;
}

const MESES_NOMBRES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function sumar(valores: number[]): number {
  return valores.reduce((acc, v) => acc + v, 0);
}

export default function MatrizBtAnualCard({ token }: MatrizBtAnualCardProps) {
  const anioActual = new Date().getFullYear();
  const opcionesAnio = useMemo(
    () => [anioActual - 1, anioActual, anioActual + 1],
    [anioActual]
  );

  const [anio, setAnio] = useState<number>(anioActual);
  const [origen, setOrigen] = useState<OrigenBt>('todos');
  const [resumen, setResumen] = useState<ResumenBtAnual | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; message: string } | null>(null);

  // Edición de metas
  const [metasModalOpen, setMetasModalOpen] = useState<boolean>(false);
  const [metasBorrador, setMetasBorrador] = useState<number[]>(() => Array(12).fill(0));
  const [confirmandoMetas, setConfirmandoMetas] = useState<boolean>(false);
  const [savingMetas, setSavingMetas] = useState<boolean>(false);

  const recargarResumen = async (targetAnio: number, targetOrigen: OrigenBt) => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchResumenBtAnual(token, targetAnio, targetOrigen);
    if (res.success && res.data) {
      setResumen(res.data);
    } else {
      setLoadError(res.error || 'No se pudo calcular la matriz anual oficial.');
    }
    setLoading(false);
  };

  useEffect(() => {
    let cancelado = false;
    async function cargar() {
      const res = await fetchResumenBtAnual(token, anio, origen);
      if (cancelado) return;
      if (res.success && res.data) {
        setResumen(res.data);
        setLoadError(null);
      } else {
        setLoadError(res.error || 'No se pudo calcular la matriz anual oficial.');
      }
      setLoading(false);
    }
    void cargar();
    return () => {
      cancelado = true;
    };
  }, [token, anio, origen]);

  const handleChangeAnio = (nuevoAnio: number) => {
    setAnio(nuevoAnio);
    setLoading(true);
    setLoadError(null);
  };

  const handleChangeOrigen = (nuevoOrigen: OrigenBt) => {
    setOrigen(nuevoOrigen);
    setLoading(true);
    setLoadError(null);
  };

  const handleExportarExcel = async () => {
    setExporting(true);
    setFeedback(null);
    const res = await descargarExcelBtAnual(token, anio, origen);
    setExporting(false);
    if (res.success) {
      setFeedback({
        type: 'success',
        message: `Excel oficial BT descargado: ${res.filename}`,
      });
    } else {
      setFeedback({
        type: 'danger',
        message: res.error || 'No se pudo descargar el Excel oficial BT.',
      });
    }
  };

  const abrirModalMetas = () => {
    const actuales = resumen?.totales.metas_mes || Array(12).fill(0);
    setMetasBorrador([...actuales]);
    setConfirmandoMetas(false);
    setMetasModalOpen(true);
  };

  const handleGuardarMetas = async () => {
    setSavingMetas(true);
    setFeedback(null);
    const payload = metasBorrador.map((meta, idx) => ({
      mes: idx + 1,
      meta: Math.max(0, Math.floor(Number.isFinite(meta) ? meta : 0)),
    }));
    const res = await guardarMetasColocacion(token, anio, payload);
    setSavingMetas(false);
    setConfirmandoMetas(false);
    setMetasModalOpen(false);
    if (res.success) {
      setFeedback({
        type: 'success',
        message: `Metas de colocación ${anio} actualizadas (total anual: ${res.data?.meta_anual ?? 0}).`,
      });
      await recargarResumen(anio, origen);
    } else {
      setFeedback({
        type: 'danger',
        message: res.error || 'No se pudieron actualizar las metas mensuales.',
      });
    }
  };

  const filasMatriz = useMemo(() => {
    if (!resumen) return [];
    const { MTRIA, TSU, ING_LIC } = resumen.indicadores;
    return [
      { etiqueta: 'Vacantes registradas — Maestría', valores: MTRIA.vacantes_registradas, dest: false },
      { etiqueta: 'Nuevas vacantes — Maestría', valores: MTRIA.vacantes_nuevas, dest: false },
      { etiqueta: 'Postulantes — Maestría', valores: MTRIA.postulantes, dest: false },
      { etiqueta: 'Colocados BT — Maestría', valores: MTRIA.colocados, dest: true },

      { etiqueta: 'Vacantes registradas — TSU', valores: TSU.vacantes_registradas, dest: false },
      { etiqueta: 'Nuevas vacantes — TSU', valores: TSU.vacantes_nuevas, dest: false },
      { etiqueta: 'Postulantes — TSU', valores: TSU.postulantes, dest: false },
      { etiqueta: 'Colocados BT — TSU', valores: TSU.colocados, dest: true },

      { etiqueta: 'Vacantes registradas — ING/LIC', valores: ING_LIC.vacantes_registradas, dest: false },
      { etiqueta: 'Nuevas vacantes — ING/LIC', valores: ING_LIC.vacantes_nuevas, dest: false },
      { etiqueta: 'Postulantes — ING/LIC', valores: ING_LIC.postulantes, dest: false },
      { etiqueta: 'Colocados BT — ING/LIC', valores: ING_LIC.colocados, dest: true },
    ];
  }, [resumen]);

  const metaTotalBorrador = useMemo(() => sumar(metasBorrador), [metasBorrador]);

  return (
    <Card padding="md" className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-divider pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="wine">Formato Oficial UTH</Tag>
            <span className="text-caption text-ink-muted">· Seguimiento Anual de Bolsa de Trabajo</span>
          </div>
          <h3 className="text-body font-semibold text-ink">
            Matriz Mensual de Colocación, Metas y Excel Oficial BT
          </h3>
          <p className="text-caption text-ink-muted">
            Consolida vacantes, postulantes y colocados por nivel académico (Bolsa en línea y Eventos).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-28">
            <Field label="Año">
              <Select
                aria-label="Seleccionar año de reporte"
                value={String(anio)}
                onChange={(e) => handleChangeAnio(Number(e.target.value))}
              >
                {opcionesAnio.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="w-44">
            <Field label="Origen">
              <Select
                aria-label="Filtrar origen de colocación"
                value={origen}
                onChange={(e) => handleChangeOrigen(e.target.value as OrigenBt)}
              >
                <option value="todos">Todos (Bolsa + Eventos)</option>
                <option value="bolsa">Solo Bolsa en línea</option>
                <option value="evento">Solo Eventos</option>
              </Select>
            </Field>
          </div>

          <Button
            variant="secondary"
            size="md"
            icon={<Target className="size-4" />}
            onClick={abrirModalMetas}
            disabled={loading}
          >
            Editar metas
          </Button>

          <Button
            variant="primary"
            size="md"
            icon={<FileSpreadsheet className="size-4" />}
            loading={exporting}
            disabled={loading}
            onClick={() => void handleExportarExcel()}
          >
            Exportar Excel oficial BT
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert
          tone={feedback.type}
          action={
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-caption font-semibold hover:underline cursor-pointer"
            >
              Cerrar
            </button>
          }
        >
          {feedback.message}
        </Alert>
      )}

      {loading ? (
        <div className="py-12 text-center space-y-2">
          <Loader2 className="size-6 text-brand animate-spin mx-auto" />
          <p className="text-caption text-ink-muted">Calculando matriz mensual {anio}…</p>
        </div>
      ) : loadError || !resumen ? (
        <ErrorRetryState
          title="No se pudo cargar la matriz mensual BT"
          description={loadError || undefined}
          onRetry={() => void recargarResumen(anio, origen)}
        />
      ) : (
        <ScrollTable ariaLabel={`Matriz anual de bolsa de trabajo ${anio}`}>
          <table className="w-full text-left text-caption">
            <thead className="border-b border-hairline bg-parchment text-fine uppercase text-ink-64">
              <tr>
                <th className="px-3 py-2.5 min-w-56">Indicador</th>
                {resumen.meses.map((m) => (
                  <th key={m} className="px-2.5 py-2.5 text-center tabular-nums">{m}</th>
                ))}
                <th className="px-3 py-2.5 text-center font-bold text-ink">SUBTOTAL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {filasMatriz.map((fila) => (
                <tr key={fila.etiqueta} className={fila.dest ? 'bg-surface-soft font-semibold' : ''}>
                  <td className="px-3 py-2 text-ink">{fila.etiqueta}</td>
                  {fila.valores.map((val, idx) => (
                    <td key={idx} className="px-2.5 py-2 text-center tabular-nums text-ink">
                      {val}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center font-semibold tabular-nums text-ink">
                    {sumar(fila.valores)}
                  </td>
                </tr>
              ))}

              <tr className="bg-primary-tint font-bold">
                <td className="px-3 py-2.5 text-ink">Total colocados BT</td>
                {resumen.totales.colocados_mes.map((val, idx) => (
                  <td key={idx} className="px-2.5 py-2.5 text-center tabular-nums text-ink">
                    {val}
                  </td>
                ))}
                <td className="px-3 py-2.5 text-center tabular-nums text-primary">
                  {resumen.totales.colocados_anual}
                </td>
              </tr>

              <tr className="bg-parchment font-semibold">
                <td className="px-3 py-2 text-ink">META mensual</td>
                {resumen.totales.metas_mes.map((val, idx) => (
                  <td key={idx} className="px-2.5 py-2 text-center tabular-nums text-ink">
                    {val}
                  </td>
                ))}
                <td className="px-3 py-2 text-center tabular-nums text-ink">
                  {resumen.totales.meta_anual}
                </td>
              </tr>

              <tr className="font-semibold">
                <td className="px-3 py-2 text-ink">AVANCE %</td>
                {resumen.totales.avance_mes.map((val, idx) => (
                  <td key={idx} className="px-2.5 py-2 text-center tabular-nums text-ink-64">
                    {Math.round(val)}%
                  </td>
                ))}
                <td className="px-3 py-2 text-center tabular-nums text-wine">
                  {Math.round(resumen.totales.avance_anual)}%
                </td>
              </tr>
            </tbody>
          </table>
        </ScrollTable>
      )}

      {/* Modal de Edición de Metas Mensuales */}
      <Modal
        open={metasModalOpen}
        onClose={() => !savingMetas && setMetasModalOpen(false)}
        dismissible={!savingMetas}
        size="lg"
        title={`Metas de colocación mensual — ${anio}`}
        description={`Suma anual configurada: ${metaTotalBorrador} colocaciones.`}
        footer={
          confirmandoMetas ? (
            <>
              <Button
                variant="pearl"
                size="md"
                disabled={savingMetas}
                onClick={() => setConfirmandoMetas(false)}
              >
                Volver a editar
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={savingMetas}
                onClick={() => void handleGuardarMetas()}
              >
                Confirmar y guardar metas
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="pearl"
                size="md"
                onClick={() => setMetasModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => setConfirmandoMetas(true)}
              >
                Guardar metas
              </Button>
            </>
          )
        }
      >
        {confirmandoMetas ? (
          <div className="space-y-4">
            <Alert tone="warning">
              Se actualizarán las 12 metas mensuales del año {anio} con una meta anual total de{' '}
              <strong>{metaTotalBorrador}</strong> colocaciones. Esta acción impacta el cálculo de avance en el tablero y en el Excel oficial BT.
            </Alert>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {MESES_NOMBRES.map((nombreMes, idx) => (
              <Field key={nombreMes} label={nombreMes}>
                <Input
                  type="number"
                  min={0}
                  value={String(metasBorrador[idx] ?? 0)}
                  onChange={(e) => {
                    const val = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                    setMetasBorrador((prev) => prev.map((item, i) => (i === idx ? val : item)));
                  }}
                />
              </Field>
            ))}
          </div>
        )}
      </Modal>
    </Card>
  );
}
