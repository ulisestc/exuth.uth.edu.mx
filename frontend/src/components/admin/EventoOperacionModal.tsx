'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AreaEstudio,
  EgresadoProfile,
  EmpresaListItem,
  EventoItem,
  Giro,
  Sector,
  fetchAreasEstudio,
  fetchGiros,
  fetchSectores,
} from '@/lib/api';
import {
  EventoOperacionDetalle,
  EventoPostulacionOperacion,
  altaRapidaEmpresaEvento,
  buscarEgresadosOperacion,
  confirmarContratadoEvento,
  crearVacanteEvento,
  fetchEmpresasOperacion,
  fetchEventoOperacion,
  registrarPostulacionEvento,
  vincularEmpresaEvento,
} from '@/lib/api-operacion';
import {
  Alert,
  Button,
  Code,
  EmptyState,
  Field,
  Input,
  Modal,
  ScrollTable,
  SearchInput,
  SegmentedTabs,
  Select,
  StatusPill,
  Tag,
  Textarea,
} from '@/components/ui';
import { ErrorRetryState } from '@/components/shared/ErrorRetryState';

type OperacionTab = 'empresas' | 'vacantes' | 'postulaciones' | 'colocaciones';

interface EventoOperacionModalProps {
  open: boolean;
  evento: EventoItem | null;
  token: string;
  onClose: () => void;
  onUpdated: () => void;
}

export default function EventoOperacionModal({
  open,
  evento,
  token,
  onClose,
  onUpdated,
}: EventoOperacionModalProps) {
  const [tab, setTab] = useState<OperacionTab>('empresas');
  const [detalle, setDetalle] = useState<EventoOperacionDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Catálogos auxiliares
  const [empresasCatalogo, setEmpresasCatalogo] = useState<EmpresaListItem[]>([]);
  const [areasCatalogo, setAreasCatalogo] = useState<AreaEstudio[]>([]);
  const [girosCatalogo, setGirosCatalogo] = useState<Giro[]>([]);
  const [sectoresCatalogo, setSectoresCatalogo] = useState<Sector[]>([]);

  // Pestaña 1: Empresas
  const [modoEmpresa, setModoEmpresa] = useState<'vincular' | 'nueva'>('vincular');
  const [empresaIdSel, setEmpresaIdSel] = useState<string>('');
  const [nuevaEmp, setNuevaEmp] = useState({
    nombre: '',
    correo_contacto: '',
    domicilio: '',
    ciudad: '',
    estado: 'Puebla',
    telefono_oficina: '',
    actividad_de_la_empresa: '',
    tipo_empresa: 'PRIVADA',
    giro: '',
    sector: '',
    nombre_contacto: '',
    cargo_contacto: '',
  });

  // Pestaña 2: Vacantes
  const [nuevaVac, setNuevaVac] = useState({
    empresa: '',
    titulo: '',
    area_estudio: '',
    nivel_estudios: 'ING_LIC' as 'TSU' | 'ING_LIC' | 'MTRIA',
    modalidad: 'presencial' as 'presencial' | 'home_office' | 'hibrido',
    tipo_contratacion: 'tiempo_completo' as 'tiempo_completo' | 'indeterminado' | 'temporal' | 'medio_tiempo',
    num_candidatos: '1',
    sueldo_minimo: '',
    sueldo_maximo: '',
    horario_trabajo: '',
  });

  // Pestaña 3: Postulaciones
  const [vacantePostSel, setVacantePostSel] = useState<string>('');
  const [busquedaEgr, setBusquedaEgr] = useState('');
  const [buscandoEgr, setBuscandoEgr] = useState(false);
  const [resultadosEgr, setResultadosEgr] = useState<EgresadoProfile[]>([]);
  const [egresadoSel, setEgresadoSel] = useState<string>('');
  const [notasPost, setNotasPost] = useState('');

  // Confirmación antes de contratar
  const [confirmContratar, setConfirmContratar] = useState<EventoPostulacionOperacion | null>(null);
  const [obsContratar, setObsContratar] = useState('');

  const cargarOperacion = useCallback(async () => {
    if (!evento) return;
    setLoading(true);
    setLoadError(null);
    const res = await fetchEventoOperacion(token, evento.id);
    if (res.success && res.data) {
      setDetalle(res.data);
      if (res.data.empresas.length > 0 && !nuevaVac.empresa) {
        setNuevaVac((prev) => ({ ...prev, empresa: String(res.data?.empresas[0].id || '') }));
      }
      if (res.data.vacantes.length > 0 && !vacantePostSel) {
        setVacantePostSel(String(res.data.vacantes[0].id));
      }
    } else {
      setLoadError(res.error || 'No se pudo cargar la consola operativa del evento.');
    }
    setLoading(false);
  }, [evento, token, nuevaVac.empresa, vacantePostSel]);

  const cargarCatalogos = useCallback(async () => {
    const [emps, areas, giros, sectores] = await Promise.all([
      fetchEmpresasOperacion(token),
      fetchAreasEstudio(),
      fetchGiros(),
      fetchSectores(),
    ]);
    setEmpresasCatalogo(emps);
    setAreasCatalogo(areas);
    setGirosCatalogo(giros);
    setSectoresCatalogo(sectores);
  }, [token]);

  useEffect(() => {
    if (!open || !evento) return;
    let cancelado = false;
    async function inicializar() {
      const [resOp, emps, areas, giros, sectores] = await Promise.all([
        fetchEventoOperacion(token, evento!.id),
        fetchEmpresasOperacion(token),
        fetchAreasEstudio(),
        fetchGiros(),
        fetchSectores(),
      ]);
      if (cancelado) return;
      if (resOp.success && resOp.data) {
        setDetalle(resOp.data);
        if (resOp.data.empresas.length > 0) {
          setNuevaVac((prev) => ({
            ...prev,
            empresa: prev.empresa || String(resOp.data?.empresas[0].id || ''),
          }));
        }
        if (resOp.data.vacantes.length > 0) {
          setVacantePostSel((prev) => prev || String(resOp.data?.vacantes[0].id || ''));
        }
      } else {
        setLoadError(resOp.error || 'No se pudo cargar la consola operativa del evento.');
      }
      setEmpresasCatalogo(emps);
      setAreasCatalogo(areas);
      setGirosCatalogo(giros);
      setSectoresCatalogo(sectores);
      setLoading(false);
    }
    void inicializar();
    return () => {
      cancelado = true;
    };
  }, [open, evento, token]);

  const empresasDisponibles = useMemo(() => {
    const vinculadas = new Set((detalle?.empresas || []).map((e) => e.id));
    return empresasCatalogo.filter((e) => !vinculadas.has(e.id));
  }, [empresasCatalogo, detalle?.empresas]);

  const handleVincularEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evento || !empresaIdSel) return;
    setSaving(true);
    setFeedback(null);
    const res = await vincularEmpresaEvento(token, evento.id, Number(empresaIdSel));
    setSaving(false);
    if (res.success) {
      setEmpresaIdSel('');
      setFeedback({ type: 'success', message: res.detail || 'Empresa vinculada al evento.' });
      await cargarOperacion();
      onUpdated();
    } else {
      setFeedback({ type: 'danger', message: res.error || 'No se pudo vincular la empresa.' });
    }
  };

  const handleAltaRapidaEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evento) return;
    if (!nuevaEmp.giro || !nuevaEmp.sector) {
      setFeedback({ type: 'danger', message: 'Selecciona el giro y el sector de la empresa.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const res = await altaRapidaEmpresaEvento(token, evento.id, {
      ...nuevaEmp,
      giro: Number(nuevaEmp.giro),
      sector: Number(nuevaEmp.sector),
    });
    setSaving(false);
    if (res.success) {
      setNuevaEmp({
        nombre: '',
        correo_contacto: '',
        domicilio: '',
        ciudad: '',
        estado: 'Puebla',
        telefono_oficina: '',
        actividad_de_la_empresa: '',
        tipo_empresa: 'PRIVADA',
        giro: '',
        sector: '',
        nombre_contacto: '',
        cargo_contacto: '',
      });
      setModoEmpresa('vincular');
      setFeedback({ type: 'success', message: res.detail || 'Empresa creada y vinculada al evento.' });
      await Promise.all([cargarOperacion(), cargarCatalogos()]);
      onUpdated();
    } else {
      setFeedback({ type: 'danger', message: res.error || 'Error en alta rápida de empresa.' });
    }
  };

  const handleCrearVacante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evento) return;
    if (!nuevaVac.empresa || !nuevaVac.titulo.trim() || !nuevaVac.area_estudio) {
      setFeedback({ type: 'danger', message: 'Selecciona empresa, puesto y área de estudio.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const res = await crearVacanteEvento(token, evento.id, {
      empresa: Number(nuevaVac.empresa),
      titulo: nuevaVac.titulo.trim(),
      area_estudio: Number(nuevaVac.area_estudio),
      nivel_estudios: nuevaVac.nivel_estudios,
      modalidad: nuevaVac.modalidad,
      tipo_contratacion: nuevaVac.tipo_contratacion,
      num_candidatos: Math.max(1, Number(nuevaVac.num_candidatos) || 1),
      sueldo_minimo: nuevaVac.sueldo_minimo.trim() || undefined,
      sueldo_maximo: nuevaVac.sueldo_maximo.trim() || undefined,
      horario_trabajo: nuevaVac.horario_trabajo.trim() || undefined,
    });
    setSaving(false);
    if (res.success) {
      setNuevaVac((prev) => ({
        ...prev,
        titulo: '',
        sueldo_minimo: '',
        sueldo_maximo: '',
        horario_trabajo: '',
      }));
      setFeedback({ type: 'success', message: res.detail || 'Vacante registrada en el evento.' });
      await cargarOperacion();
      onUpdated();
    } else {
      setFeedback({ type: 'danger', message: res.error || 'No se pudo registrar la vacante.' });
    }
  };

  const handleBuscarEgresados = async () => {
    setBuscandoEgr(true);
    setFeedback(null);
    const res = await buscarEgresadosOperacion(token, busquedaEgr);
    setBuscandoEgr(false);
    if (res.success) {
      setResultadosEgr(res.data);
      if (res.data.length > 0) {
        setEgresadoSel(String(res.data[0].id));
      } else {
        setEgresadoSel('');
      }
    } else {
      setFeedback({ type: 'danger', message: res.error || 'No se pudo buscar egresados.' });
    }
  };

  const handleRegistrarPostulacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evento || !vacantePostSel || !egresadoSel) {
      setFeedback({ type: 'danger', message: 'Selecciona vacante del evento y un egresado.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const res = await registrarPostulacionEvento(token, evento.id, {
      vacante: Number(vacantePostSel),
      egresado: Number(egresadoSel),
      notas_uth: notasPost.trim() || undefined,
    });
    setSaving(false);
    if (res.success) {
      setNotasPost('');
      setFeedback({ type: 'success', message: res.detail || 'Postulación registrada.' });
      await cargarOperacion();
      onUpdated();
    } else {
      setFeedback({ type: 'danger', message: res.error || 'No se pudo registrar la postulación.' });
    }
  };

  const handleConfirmarContratacion = async () => {
    if (!evento || !confirmContratar) return;
    setSaving(true);
    setFeedback(null);
    const res = await confirmarContratadoEvento(token, evento.id, {
      postulacion_id: confirmContratar.id,
      observaciones: obsContratar.trim() || undefined,
    });
    setSaving(false);
    setConfirmContratar(null);
    setObsContratar('');
    if (res.success) {
      setFeedback({
        type: 'success',
        message: res.detail || 'Contratación confirmada y egresado inactivado automáticamente.',
      });
      await cargarOperacion();
      onUpdated();
    } else {
      setFeedback({ type: 'danger', message: res.error || 'No se pudo confirmar la contratación.' });
    }
  };

  const contadores = detalle?.contadores || {
    empresas: 0,
    vacantes: 0,
    postulaciones: 0,
    colocaciones: 0,
  };

  return (
    <>
      <Modal
        open={open}
        onClose={() => !saving && onClose()}
        dismissible={!saving}
        size="xl"
        eyebrow="Operación presencial de evento"
        title={evento ? evento.nombre : 'Operación del evento'}
        description="Captura manual de empresas participantes, vacantes recopiladas, egresados postulados y contrataciones confirmadas."
      >
        <div className="space-y-5">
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

          {loading && !detalle ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="size-7 text-brand animate-spin mx-auto" />
              <p className="text-caption text-ink-64">Cargando operación del evento…</p>
            </div>
          ) : loadError ? (
            <ErrorRetryState
              title="No se pudo cargar la operación del evento"
              description={loadError}
              onRetry={() => void cargarOperacion()}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedTabs<OperacionTab>
                  value={tab}
                  onChange={setTab}
                  ariaLabel="Secciones de operación del evento"
                  items={[
                    { id: 'empresas', label: 'Empresas', icon: Building2, count: contadores.empresas },
                    { id: 'vacantes', label: 'Vacantes', icon: Briefcase, count: contadores.vacantes },
                    { id: 'postulaciones', label: 'Postulados', icon: Users, count: contadores.postulaciones },
                    { id: 'colocaciones', label: 'Contratados', icon: Award, count: contadores.colocaciones },
                  ]}
                />
              </div>

              {/* PESTAÑA 1: EMPRESAS PARTICIPANTES */}
              {tab === 'empresas' && (
                <div className="space-y-5">
                  <div className="rounded-card border border-border-card bg-parchment/50 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-caption font-semibold uppercase tracking-wider text-ink">
                        Agregar empresa al evento
                      </h3>
                      <div className="flex items-center gap-2">
                        <Button
                          variant={modoEmpresa === 'vincular' ? 'dark' : 'pearl'}
                          size="sm"
                          onClick={() => setModoEmpresa('vincular')}
                        >
                          Vincular existente
                        </Button>
                        <Button
                          variant={modoEmpresa === 'nueva' ? 'dark' : 'pearl'}
                          size="sm"
                          icon={<Plus className="size-3.5" />}
                          onClick={() => setModoEmpresa('nueva')}
                        >
                          Alta rápida de empresa
                        </Button>
                      </div>
                    </div>

                    {modoEmpresa === 'vincular' ? (
                      <form onSubmit={handleVincularEmpresa} className="flex flex-col sm:flex-row gap-3 sm:items-end">
                        <Field label="Empresa registrada en EXUTH" className="flex-1">
                          <Select
                            value={empresaIdSel}
                            onChange={(e) => setEmpresaIdSel(e.target.value)}
                          >
                            <option value="">Selecciona una empresa…</option>
                            {empresasDisponibles.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.nombre} {emp.ciudad ? `(${emp.ciudad})` : ''}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Button
                          type="submit"
                          variant="primary"
                          size="md"
                          loading={saving}
                          disabled={!empresaIdSel}
                        >
                          Vincular empresa
                        </Button>
                      </form>
                    ) : (
                      <form onSubmit={handleAltaRapidaEmpresa} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <Field label="Nombre de la empresa" required>
                          <Input
                            required
                            value={nuevaEmp.nombre}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, nombre: e.target.value })}
                          />
                        </Field>
                        <Field label="Correo de contacto" required>
                          <Input
                            type="email"
                            required
                            value={nuevaEmp.correo_contacto}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, correo_contacto: e.target.value })}
                          />
                        </Field>
                        <Field label="Domicilio" required>
                          <Input
                            required
                            value={nuevaEmp.domicilio}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, domicilio: e.target.value })}
                          />
                        </Field>
                        <div className="grid grid-cols-2 gap-2">
                          <Field label="Ciudad">
                            <Input
                              value={nuevaEmp.ciudad}
                              onChange={(e) => setNuevaEmp({ ...nuevaEmp, ciudad: e.target.value })}
                            />
                          </Field>
                          <Field label="Estado">
                            <Input
                              value={nuevaEmp.estado}
                              onChange={(e) => setNuevaEmp({ ...nuevaEmp, estado: e.target.value })}
                            />
                          </Field>
                        </div>
                        <Field label="Actividad de la empresa" required>
                          <Input
                            required
                            value={nuevaEmp.actividad_de_la_empresa}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, actividad_de_la_empresa: e.target.value })}
                          />
                        </Field>
                        <Field label="Tipo de empresa">
                          <Select
                            value={nuevaEmp.tipo_empresa}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, tipo_empresa: e.target.value })}
                          >
                            <option value="PRIVADA">Privada</option>
                            <option value="PUBLICA">Pública</option>
                            <option value="SOCIAL">Social / ONG</option>
                            <option value="EDUCATIVA">Educativa</option>
                          </Select>
                        </Field>
                        <Field label="Giro" required>
                          <Select
                            required
                            value={nuevaEmp.giro}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, giro: e.target.value })}
                          >
                            <option value="">Selecciona giro…</option>
                            {girosCatalogo.map((g) => (
                              <option key={g.id} value={g.id}>{g.nombre}</option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Sector" required>
                          <Select
                            required
                            value={nuevaEmp.sector}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, sector: e.target.value })}
                          >
                            <option value="">Selecciona sector…</option>
                            {sectoresCatalogo.map((s) => (
                              <option key={s.id} value={s.id}>{s.nombre}</option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Nombre de contacto" required>
                          <Input
                            required
                            value={nuevaEmp.nombre_contacto}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, nombre_contacto: e.target.value })}
                          />
                        </Field>
                        <Field label="Cargo de contacto" required>
                          <Input
                            required
                            value={nuevaEmp.cargo_contacto}
                            onChange={(e) => setNuevaEmp({ ...nuevaEmp, cargo_contacto: e.target.value })}
                          />
                        </Field>
                        <div className="md:col-span-2 flex justify-end">
                          <Button type="submit" variant="primary" size="md" loading={saving}>
                            Registrar y vincular empresa
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>

                  {(detalle?.empresas.length || 0) === 0 ? (
                    <EmptyState
                      icon={Building2}
                      title="Sin empresas participantes"
                      description="Vincula empresas registradas o da de alta una nueva para comenzar a capturar vacantes."
                    />
                  ) : (
                    <ScrollTable ariaLabel="Empresas participantes del evento">
                      <table className="w-full text-left text-caption">
                        <thead className="border-b border-hairline bg-parchment text-fine uppercase text-ink-64">
                          <tr>
                            <th className="px-4 py-3">Empresa</th>
                            <th className="px-4 py-3">Giro / Sector</th>
                            <th className="px-4 py-3">Ubicación</th>
                            <th className="px-4 py-3">Contacto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                          {detalle?.empresas.map((emp) => (
                            <tr key={emp.id}>
                              <td className="px-4 py-3 font-semibold text-ink">{emp.nombre}</td>
                              <td className="px-4 py-3 text-ink-64">
                                {emp.giro_nombre || '-'} · {emp.sector_nombre || '-'}
                              </td>
                              <td className="px-4 py-3 text-ink-64">
                                {[emp.ciudad, emp.estado].filter(Boolean).join(', ') || '-'}
                              </td>
                              <td className="px-4 py-3 text-ink-64">
                                {emp.nombre_contacto} ({emp.correo_contacto})
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ScrollTable>
                  )}
                </div>
              )}

              {/* PESTAÑA 2: VACANTES RECOPILADAS */}
              {tab === 'vacantes' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleCrearVacante}
                    className="rounded-card border border-border-card bg-parchment/50 p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                  >
                    <div className="md:col-span-2">
                      <h3 className="text-caption font-semibold uppercase tracking-wider text-ink">
                        Registrar vacante recopilada en evento
                      </h3>
                    </div>
                    <Field label="Empresa empleadora" required>
                      <Select
                        required
                        value={nuevaVac.empresa}
                        onChange={(e) => setNuevaVac({ ...nuevaVac, empresa: e.target.value })}
                      >
                        <option value="">Selecciona empresa…</option>
                        {(detalle?.empresas.length ? detalle.empresas : empresasCatalogo).map((emp) => (
                          <option key={emp.id} value={emp.id}>{emp.nombre}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Nombre del puesto" required>
                      <Input
                        required
                        placeholder="Ej. Técnico de Mantenimiento"
                        value={nuevaVac.titulo}
                        onChange={(e) => setNuevaVac({ ...nuevaVac, titulo: e.target.value })}
                      />
                    </Field>
                    <Field label="Área de estudio" required>
                      <Select
                        required
                        value={nuevaVac.area_estudio}
                        onChange={(e) => setNuevaVac({ ...nuevaVac, area_estudio: e.target.value })}
                      >
                        <option value="">Selecciona área…</option>
                        {areasCatalogo.map((a) => (
                          <option key={a.id} value={a.id}>{a.nombre}</option>
                        ))}
                      </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Nivel requerido">
                        <Select
                          value={nuevaVac.nivel_estudios}
                          onChange={(e) =>
                            setNuevaVac({
                              ...nuevaVac,
                              nivel_estudios: e.target.value as 'TSU' | 'ING_LIC' | 'MTRIA',
                            })
                          }
                        >
                          <option value="TSU">TSU</option>
                          <option value="ING_LIC">ING / LIC</option>
                          <option value="MTRIA">Maestría</option>
                        </Select>
                      </Field>
                      <Field label="Plazas">
                        <Input
                          type="number"
                          min={1}
                          value={nuevaVac.num_candidatos}
                          onChange={(e) => setNuevaVac({ ...nuevaVac, num_candidatos: e.target.value })}
                        />
                      </Field>
                    </div>
                    <Field label="Modalidad">
                      <Select
                        value={nuevaVac.modalidad}
                        onChange={(e) =>
                          setNuevaVac({
                            ...nuevaVac,
                            modalidad: e.target.value as 'presencial' | 'home_office' | 'hibrido',
                          })
                        }
                      >
                        <option value="presencial">Presencial</option>
                        <option value="hibrido">Híbrido</option>
                        <option value="home_office">Home Office</option>
                      </Select>
                    </Field>
                    <Field label="Horario de trabajo">
                      <Input
                        placeholder="Ej. L-V 8:00 a 17:00"
                        value={nuevaVac.horario_trabajo}
                        onChange={(e) => setNuevaVac({ ...nuevaVac, horario_trabajo: e.target.value })}
                      />
                    </Field>
                    <div className="md:col-span-2 flex justify-end">
                      <Button type="submit" variant="primary" size="md" loading={saving}>
                        Registrar vacante en evento
                      </Button>
                    </div>
                  </form>

                  {(detalle?.vacantes.length || 0) === 0 ? (
                    <EmptyState
                      icon={Briefcase}
                      title="Sin vacantes recopiladas"
                      description="Registra las vacantes recibidas durante el evento para postular egresados."
                    />
                  ) : (
                    <ScrollTable ariaLabel="Vacantes recopiladas en el evento">
                      <table className="w-full text-left text-caption">
                        <thead className="border-b border-hairline bg-parchment text-fine uppercase text-ink-64">
                          <tr>
                            <th className="px-4 py-3">Clave / F.O.L.</th>
                            <th className="px-4 py-3">Puesto</th>
                            <th className="px-4 py-3">Empresa</th>
                            <th className="px-4 py-3">Nivel</th>
                            <th className="px-4 py-3">Postulados</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                          {detalle?.vacantes.map((v) => (
                            <tr key={v.id}>
                              <td className="px-4 py-3">
                                <Code>{v.clave_vacante}</Code>
                                {v.folio_fol ? (
                                  <span className="ml-2 text-fine text-ink-64">FOL {v.folio_fol}</span>
                                ) : null}
                              </td>
                              <td className="px-4 py-3 font-semibold text-ink">{v.titulo}</td>
                              <td className="px-4 py-3 text-ink-64">{v.empresa_nombre}</td>
                              <td className="px-4 py-3"><Tag>{v.nivel_estudios}</Tag></td>
                              <td className="px-4 py-3 font-semibold tabular-nums">{v.num_postulaciones}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ScrollTable>
                  )}
                </div>
              )}

              {/* PESTAÑA 3: EGRESADOS POSTULADOS */}
              {tab === 'postulaciones' && (
                <div className="space-y-5">
                  <div className="rounded-card border border-border-card bg-parchment/50 p-4 space-y-4">
                    <div className="space-y-1">
                      <h3 className="text-caption font-semibold uppercase tracking-wider text-ink">
                        Postular egresado manualmente
                      </h3>
                      <p className="text-fine text-ink-64">
                        Registro presencial: no exige CV en PDF cargado previamente. Solo egresados activos y verificados en padrón.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                      <div className="flex-1">
                        <SearchInput
                          value={busquedaEgr}
                          onChange={(e) => setBusquedaEgr(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleBuscarEgresados();
                            }
                          }}
                          placeholder="Buscar egresado por matrícula o nombre…"
                        />
                      </div>
                      <Button
                        variant="secondary"
                        size="md"
                        loading={buscandoEgr}
                        icon={<Search className="size-4" />}
                        onClick={() => void handleBuscarEgresados()}
                      >
                        Buscar egresado
                      </Button>
                    </div>

                    <form onSubmit={handleRegistrarPostulacion} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <Field label="Vacante del evento" required>
                        <Select
                          required
                          value={vacantePostSel}
                          onChange={(e) => setVacantePostSel(e.target.value)}
                        >
                          <option value="">Selecciona vacante…</option>
                          {detalle?.vacantes.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.titulo} — {v.empresa_nombre}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Egresado encontrado" required>
                        <Select
                          required
                          value={egresadoSel}
                          onChange={(e) => setEgresadoSel(e.target.value)}
                        >
                          <option value="">
                            {resultadosEgr.length === 0 ? 'Usa el buscador arriba…' : 'Selecciona egresado…'}
                          </option>
                          {resultadosEgr.map((eg) => (
                            <option key={eg.id} value={eg.id}>
                              {eg.matricula} · {eg.nombre_completo || `${eg.nombres || ''} ${eg.apellido_paterno || ''}`.trim()} ({eg.carrera})
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Notas de entrevista presencial" optional className="md:col-span-2">
                        <Input
                          placeholder="Ej. Entregó CV impreso en módulo UTH"
                          value={notasPost}
                          onChange={(e) => setNotasPost(e.target.value)}
                        />
                      </Field>
                      <div className="md:col-span-2 flex justify-end">
                        <Button
                          type="submit"
                          variant="primary"
                          size="md"
                          loading={saving}
                          disabled={!vacantePostSel || !egresadoSel}
                          icon={<UserCheck className="size-4" />}
                        >
                          Registrar postulación
                        </Button>
                      </div>
                    </form>
                  </div>

                  {(detalle?.postulaciones.length || 0) === 0 ? (
                    <EmptyState
                      icon={Users}
                      title="Sin egresados postulados"
                      description="Busca un egresado por matrícula o nombre y asígnalo a una vacante del evento."
                    />
                  ) : (
                    <ScrollTable ariaLabel="Postulaciones registradas en el evento">
                      <table className="w-full text-left text-caption">
                        <thead className="border-b border-hairline bg-parchment text-fine uppercase text-ink-64">
                          <tr>
                            <th className="px-4 py-3">Egresado</th>
                            <th className="px-4 py-3">Matrícula</th>
                            <th className="px-4 py-3">Vacante</th>
                            <th className="px-4 py-3">Estatus</th>
                            <th className="px-4 py-3 text-right">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                          {detalle?.postulaciones.map((p) => (
                            <tr key={p.id}>
                              <td className="px-4 py-3 font-semibold text-ink">{p.egresado_nombre}</td>
                              <td className="px-4 py-3 font-mono">{p.egresado_matricula}</td>
                              <td className="px-4 py-3 text-ink-64">
                                {p.vacante_titulo} · {p.empresa_nombre}
                              </td>
                              <td className="px-4 py-3">
                                <StatusPill tone={p.ya_colocado ? 'success' : 'muted'}>
                                  {p.ya_colocado ? 'Contratado' : p.estado}
                                </StatusPill>
                              </td>
                              <td className="px-4 py-3 text-right">
                                {p.ya_colocado ? (
                                  <Tag>Colocado</Tag>
                                ) : (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    icon={<CheckCircle2 className="size-3.5" />}
                                    onClick={() => {
                                      setObsContratar('');
                                      setConfirmContratar(p);
                                    }}
                                  >
                                    Confirmar contratación
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ScrollTable>
                  )}
                </div>
              )}

              {/* PESTAÑA 4: CONTRATADOS CONFIRMADOS */}
              {tab === 'colocaciones' && (
                <div className="space-y-4">
                  {(detalle?.colocaciones.length || 0) === 0 ? (
                    <EmptyState
                      icon={Award}
                      title="Sin contrataciones confirmadas"
                      description="Desde la pestaña Postulados puedes confirmar cuando una empresa contrata a un egresado."
                    />
                  ) : (
                    <ScrollTable ariaLabel="Contratados confirmados en el evento">
                      <table className="w-full text-left text-caption">
                        <thead className="border-b border-hairline bg-parchment text-fine uppercase text-ink-64">
                          <tr>
                            <th className="px-4 py-3">Egresado</th>
                            <th className="px-4 py-3">Matrícula</th>
                            <th className="px-4 py-3">Carrera</th>
                            <th className="px-4 py-3">Vacante / Empresa</th>
                            <th className="px-4 py-3">Fecha</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                          {detalle?.colocaciones.map((c) => (
                            <tr key={c.id}>
                              <td className="px-4 py-3 font-semibold text-ink">{c.egresado_nombre}</td>
                              <td className="px-4 py-3 font-mono">{c.egresado_matricula}</td>
                              <td className="px-4 py-3 text-ink-64">{c.egresado_carrera}</td>
                              <td className="px-4 py-3 text-ink-64">
                                {c.vacante_titulo} — {c.empresa_nombre}
                              </td>
                              <td className="px-4 py-3 text-ink-64">{c.fecha_colocacion}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ScrollTable>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Modal>

      {/* Modal de confirmación antes de contratar */}
      <Modal
        open={Boolean(confirmContratar)}
        onClose={() => !saving && setConfirmContratar(null)}
        dismissible={!saving}
        size="sm"
        title="Confirmar contratación en evento"
        description={
          confirmContratar && (
            <>
              Egresado: <strong className="text-ink">{confirmContratar.egresado_nombre}</strong> ({confirmContratar.egresado_matricula})
            </>
          )
        }
        footer={
          <>
            <Button
              variant="pearl"
              size="md"
              disabled={saving}
              onClick={() => setConfirmContratar(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={saving}
              onClick={() => void handleConfirmarContratacion()}
            >
              Confirmar contratación
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="warning">
            Al confirmar la contratación, la cuenta del egresado quedará inactiva en la Bolsa de Trabajo hasta que Vinculación UTH la reactive manualmente.
          </Alert>
          <Field label="Observaciones de colocación" optional>
            <Textarea
              rows={3}
              placeholder="Ej. Contratado durante feria de empleo UTH"
              value={obsContratar}
              onChange={(e) => setObsContratar(e.target.value)}
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}
