from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Q

from core.models import Sector
from vacantes.models import Colocacion, Postulacion, Vacante

from .models import MetaColocacionMensual


SECTORES_OFICIALES_UTH = [
    'AGROINDUSTRIA',
    'ALIMENTARIO',
    'ASOCIACIÓN CIVIL',
    'AUTOPARTES',
    'BEBIDAS',
    'COMERCIO',
    'FINANCIERO',
    'LOGÍSTICA',
    'MANUFACTURA',
    'METALMECÁNICO',
    'PLÁSTICOS',
    'PÚBLICO',
    'SERVICIOS',
    'TECNOLOGÍAS DE LA INFORMACIÓN',
    'TEXTIL',
]

MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
MESES_LARGOS = [
    'ENERO',
    'FEBRERO',
    'MARZO',
    'ABRIL',
    'MAYO',
    'JUNIO',
    'JULIO',
    'AGOSTO',
    'SEPTIEMBRE',
    'OCTUBRE',
    'NOVIEMBRE',
    'DICIEMBRE',
]

NIVELES_BT = ('MTRIA', 'TSU', 'ING_LIC')


def normalizar_nivel_bt(carrera_nivel=None, egresado_nivel=None, vacante_nivel=None):
    """Mapea Carrera.nivel / Egresado.nivel_estudios / Vacante.nivel_estudios a MTRIA | TSU | ING_LIC (D1/D7)."""
    mapa_carrera = {
        'TSU': 'TSU',
        'LIC': 'ING_LIC',
        'ING': 'ING_LIC',
        'M': 'MTRIA',
    }
    if carrera_nivel in mapa_carrera:
        return mapa_carrera[carrera_nivel]
    if egresado_nivel in NIVELES_BT:
        return egresado_nivel
    if vacante_nivel in NIVELES_BT:
        return vacante_nivel
    return 'ING_LIC'


def _rango_mes(anio: int, mes: int, tz: ZoneInfo):
    inicio = datetime(anio, mes, 1, 0, 0, 0, tzinfo=tz)
    if mes == 12:
        fin = datetime(anio + 1, 1, 1, 0, 0, 0, tzinfo=tz)
    else:
        fin = datetime(anio, mes + 1, 1, 0, 0, 0, tzinfo=tz)
    return inicio, fin


def obtener_sectores_bt():
    sectores_bd = list(Sector.objects.order_by('nombre').values_list('nombre', flat=True))
    if len(sectores_bd) >= 15:
        return [s.upper() for s in sectores_bd]
    return list(SECTORES_OFICIALES_UTH)


def calcular_resumen_bt_anual(anio: int, origen: str = 'todos'):
    """
    Calcula las métricas mensuales del formato oficial BT por nivel (MTRIA, TSU, ING_LIC),
    las metas mensuales desde BD, el avance y el desglose de personas colocadas.
    """
    if origen not in ('todos', 'bolsa', 'evento'):
        raise ValueError("El parámetro 'origen' debe ser 'todos', 'bolsa' o 'evento'.")

    tz = ZoneInfo(getattr(settings, 'TIME_ZONE', 'America/Mexico_City'))

    vacantes_qs = Vacante.objects.filter(status__in=['aprobada', 'cerrada'])
    postulaciones_qs = Postulacion.objects.select_related('vacante')
    colocaciones_qs = Colocacion.objects.select_related(
        'egresado',
        'egresado__user',
        'egresado__carrera',
        'vacante',
        'vacante__empresa',
        'vacante__empresa__sector',
    )

    if origen == 'bolsa':
        vacantes_qs = vacantes_qs.filter(origen='bolsa_linea')
        postulaciones_qs = postulaciones_qs.filter(evento__isnull=True, vacante__origen='bolsa_linea')
        colocaciones_qs = colocaciones_qs.filter(evento__isnull=True)
    elif origen == 'evento':
        vacantes_qs = vacantes_qs.filter(origen='evento')
        postulaciones_qs = postulaciones_qs.filter(Q(evento__isnull=False) | Q(vacante__origen='evento'))
        colocaciones_qs = colocaciones_qs.filter(evento__isnull=False)

    inicio_anio = datetime(anio, 1, 1, 0, 0, 0, tzinfo=tz)
    fin_anio = datetime(anio + 1, 1, 1, 0, 0, 0, tzinfo=tz)

    vacantes_relevantes = list(
        vacantes_qs.filter(fecha_registro__lt=fin_anio).values(
            'id', 'nivel_estudios', 'status', 'fecha_registro'
        )
    )
    postulaciones_anio = list(
        postulaciones_qs.filter(
            fecha_postulacion__gte=inicio_anio,
            fecha_postulacion__lt=fin_anio,
        ).values('id', 'fecha_postulacion', 'vacante__nivel_estudios')
    )
    colocaciones_anio = list(
        colocaciones_qs.filter(
            fecha_colocacion__gte=inicio_anio.date(),
            fecha_colocacion__lt=fin_anio.date(),
        ).order_by('fecha_colocacion', 'id')
    )

    metas_bd = {
        m.mes: m.meta
        for m in MetaColocacionMensual.objects.filter(anio=anio)
    }

    indicadores = {
        nivel: {
            'vacantes_registradas': [0] * 12,
            'vacantes_nuevas': [0] * 12,
            'postulantes': [0] * 12,
            'colocados': [0] * 12,
        }
        for nivel in NIVELES_BT
    }
    desglose_mensual = [[] for _ in range(12)]

    for mes in range(1, 13):
        idx = mes - 1
        ini, fin = _rango_mes(anio, mes, tz)

        for v in vacantes_relevantes:
            nivel = v['nivel_estudios'] if v['nivel_estudios'] in NIVELES_BT else 'ING_LIC'
            f_reg = v['fecha_registro']
            es_del_mes = ini <= f_reg < fin
            if es_del_mes:
                indicadores[nivel]['vacantes_nuevas'][idx] += 1
            if f_reg < fin and (v['status'] == 'aprobada' or es_del_mes):
                indicadores[nivel]['vacantes_registradas'][idx] += 1

        for p in postulaciones_anio:
            if ini <= p['fecha_postulacion'] < fin:
                nivel = p['vacante__nivel_estudios']
                if nivel not in NIVELES_BT:
                    nivel = 'ING_LIC'
                indicadores[nivel]['postulantes'][idx] += 1

        for c in colocaciones_anio:
            if ini.date() <= c.fecha_colocacion < fin.date():
                eg = c.egresado
                carrera = eg.carrera if eg and eg.carrera_id else None
                nivel_bt = normalizar_nivel_bt(
                    carrera.nivel if carrera else None,
                    eg.nivel_estudios if eg else None,
                    c.vacante.nivel_estudios if c.vacante_id else None,
                )
                indicadores[nivel_bt]['colocados'][idx] += 1

                nombre_eg = (
                    f"{eg.user.nombres} {eg.user.apellido_paterno} {eg.user.apellido_materno}".strip()
                    if eg and eg.user_id
                    else '-'
                )
                siglas = (carrera.abreviatura or carrera.nombre) if carrera else '-'
                empresa_nombre = (
                    c.vacante.empresa.nombre
                    if c.vacante_id and c.vacante.empresa_id
                    else 'Colocación Externa'
                )
                sector_nombre = (
                    c.vacante.empresa.sector.nombre.upper()
                    if c.vacante_id and c.vacante.empresa_id and c.vacante.empresa.sector_id
                    else ''
                )
                desglose_mensual[idx].append({
                    'nombre': nombre_eg,
                    'matricula': str(eg.matricula) if eg and eg.matricula else '',
                    'carrera_siglas': siglas,
                    'nivel_bt': nivel_bt,
                    'genero': eg.genero if eg else '',
                    'empresa': empresa_nombre,
                    'sector': sector_nombre,
                })

    total_colocados = [
        sum(indicadores[n]['colocados'][i] for n in NIVELES_BT)
        for i in range(12)
    ]
    metas = [metas_bd.get(m, 0) for m in range(1, 13)]
    avance = [
        round((total_colocados[i] / metas[i]) * 100, 1) if metas[i] > 0 else 0.0
        for i in range(12)
    ]
    total_meta_anual = sum(metas)
    total_colocados_anual = sum(total_colocados)
    avance_anual = (
        round((total_colocados_anual / total_meta_anual) * 100, 1)
        if total_meta_anual > 0
        else 0.0
    )

    return {
        'anio': anio,
        'origen': origen,
        'meses': MESES_CORTOS,
        'meses_largos': MESES_LARGOS,
        'indicadores': indicadores,
        'totales': {
            'colocados_mes': total_colocados,
            'colocados_anual': total_colocados_anual,
            'metas_mes': metas,
            'meta_anual': total_meta_anual,
            'avance_mes': avance,
            'avance_anual': avance_anual,
        },
        'desglose_mensual': desglose_mensual,
        'sectores': obtener_sectores_bt(),
    }
