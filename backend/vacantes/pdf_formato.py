from io import BytesIO
from pathlib import Path

from django.conf import settings
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


ANCHO_UTIL = 556
ALTO_MAXIMO_CONTENIDO = 738
GRIS_ETIQUETA = colors.HexColor('#D9D9D9')
NEGRO = colors.black
BLANCO = colors.white

ESTADOS_POSTULACION_VALIDADA = ('enviada_empresa', 'Aceptada', 'Rechazada')

NIVEL_FORMATO_LABELS = {
    'TSU': 'TSU',
    'ING_LIC': 'ING / LIC',
    'MTRIA': 'MAESTRÍA',
}


def _limpiar_texto(valor, fallback='N/A', max_chars=240):
    if valor is None:
        return fallback
    texto = ' '.join(str(valor).split())
    if not texto:
        return fallback
    if len(texto) > max_chars:
        return texto[: max_chars - 1].rstrip() + '…'
    return texto


def _escapar_html(texto):
    return (
        str(texto)
        .replace('&', '&amp;')
        .replace('<', '&lt;')
        .replace('>', '&gt;')
    )


def _p(texto, style):
    return Paragraph(_escapar_html(texto), style)


def _formatear_sueldo(vacante):
    if vacante.salario_a_tratar:
        return 'A tratar en entrevista'
    s_min = vacante.sueldo_minimo
    s_max = vacante.sueldo_maximo
    if s_min is not None and s_max is not None:
        if s_min == s_max:
            return f'${s_min:,.2f} MXN'
        return f'${s_min:,.2f} - ${s_max:,.2f} MXN'
    if s_min is not None:
        return f'Desde ${s_min:,.2f} MXN'
    if s_max is not None:
        return f'Hasta ${s_max:,.2f} MXN'
    return 'No especificado'


def _formatear_idiomas(vacante, max_chars=160):
    requisitos = list(vacante.requisitos_idioma.select_related('idioma').all())
    if not requisitos:
        return 'N/A'
    partes = []
    for req in requisitos:
        nombre = req.idioma.nombre if req.idioma_id else 'Idioma'
        partes.append(f'{nombre} ({req.nivel})')
    return _limpiar_texto(', '.join(partes), fallback='N/A', max_chars=max_chars)


def _construir_estilos():
    return {
        'titulo': ParagraphStyle(
            'UTH_Titulo',
            fontName='Helvetica-Bold',
            fontSize=12.5,
            leading=14.5,
            alignment=TA_CENTER,
            textColor=NEGRO,
        ),
        'subtitulo': ParagraphStyle(
            'UTH_Subtitulo',
            fontName='Helvetica',
            fontSize=10,
            leading=12,
            alignment=TA_CENTER,
            textColor=NEGRO,
        ),
        'banda': ParagraphStyle(
            'UTH_Banda',
            fontName='Helvetica-Bold',
            fontSize=8.5,
            leading=10,
            alignment=TA_CENTER,
            textColor=NEGRO,
        ),
        'label': ParagraphStyle(
            'UTH_Label',
            fontName='Helvetica',
            fontSize=7.5,
            leading=9,
            alignment=TA_LEFT,
            textColor=NEGRO,
        ),
        'label_bold_center': ParagraphStyle(
            'UTH_LabelCenter',
            fontName='Helvetica-Bold',
            fontSize=7.5,
            leading=9,
            alignment=TA_CENTER,
            textColor=NEGRO,
        ),
        'valor': ParagraphStyle(
            'UTH_Valor',
            fontName='Helvetica',
            fontSize=7.5,
            leading=9.2,
            alignment=TA_LEFT,
            textColor=NEGRO,
        ),
        'valor_center': ParagraphStyle(
            'UTH_ValorCenter',
            fontName='Helvetica',
            fontSize=7.5,
            leading=9.2,
            alignment=TA_CENTER,
            textColor=NEGRO,
        ),
        'codigo': ParagraphStyle(
            'UTH_Codigo',
            fontName='Helvetica',
            fontSize=6.8,
            leading=8.2,
            alignment=TA_LEFT,
            textColor=NEGRO,
        ),
        'nota': ParagraphStyle(
            'UTH_Nota',
            fontName='Helvetica-Oblique',
            fontSize=6.8,
            leading=8.2,
            alignment=TA_RIGHT,
            textColor=NEGRO,
        ),
    }


def _cargar_logo():
    ruta_logo = Path(settings.BASE_DIR) / 'static' / 'images' / 'Logo_UTH_Horizontal.jpeg'
    if not ruta_logo.exists():
        return Spacer(105, 34)
    try:
        reader = ImageReader(str(ruta_logo))
        iw, ih = reader.getSize()
        ancho = 105.0
        alto = ancho * (ih / float(iw)) if iw else 34.0
        if alto > 38.0:
            alto = 38.0
            ancho = alto * (iw / float(ih)) if ih else 105.0
        return Image(str(ruta_logo), width=ancho, height=alto)
    except Exception:
        return Spacer(105, 34)


def _construir_story(vacante, factor_recorte=1.0):
    st = _construir_estilos()
    empresa = vacante.empresa

    def lim(val, max_c, fallback='N/A'):
        tope = max(25, int(max_c * factor_recorte))
        return _limpiar_texto(val, fallback=fallback, max_chars=tope)

    fecha_emision = timezone.localtime(timezone.now()).strftime('%d/%m/%Y')
    telefonos = ' / '.join(
        t for t in [empresa.telefono_oficina, empresa.telefono_celular] if t
    ) or 'N/A'
    tipo_empresa = (
        empresa.get_tipo_empresa_display()
        if getattr(empresa, 'tipo_empresa', '')
        else (empresa.sector.nombre if empresa.sector_id else 'N/A')
    )
    sexo = vacante.get_genero_display() if hasattr(vacante, 'get_genero_display') else vacante.genero
    estado_civil = (
        vacante.get_estado_civil_display()
        if hasattr(vacante, 'get_estado_civil_display')
        else vacante.estado_civil
    )
    entrevistador = vacante.entrevistador or vacante.persona_contacto
    transporte = 'Sí' if vacante.incluye_transporte else 'N/A'
    oferta = _limpiar_texto(vacante.prestaciones, fallback='N/A', max_chars=int(210 * factor_recorte))
    if vacante.incluye_comedor:
        oferta = f'{oferta}; Incluye comedor' if oferta != 'N/A' else 'Incluye comedor'

    # 1. Encabezado + Fecha
    tabla_fecha = Table(
        [[_p('Fecha', st['label_bold_center']), _p(fecha_emision, st['valor_center'])]],
        colWidths=[48, 72],
    )
    tabla_fecha.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, 0), GRIS_ETIQUETA),
        ('BACKGROUND', (1, 0), (1, 0), BLANCO),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
    ]))

    encabezado = Table(
        [
            [
                _cargar_logo(),
                [
                    _p('Universidad Tecnológica de Huejotzingo', st['titulo']),
                    Spacer(1, 2),
                    _p('Formato de vacante', st['subtitulo']),
                ],
                '',
            ],
            ['', '', tabla_fecha],
        ],
        colWidths=[118, 318, 120],
    )
    encabezado.setStyle(TableStyle([
        ('VALIGN', (0, 0), (0, 0), 'MIDDLE'),
        ('VALIGN', (1, 0), (1, 0), 'MIDDLE'),
        ('ALIGN', (2, 1), (2, 1), 'RIGHT'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ('TOPPADDING', (0, 0), (-1, -1), 1),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
    ]))

    # Estilo común para bloques de tabla con celda izquierda gris
    def estilo_bloque_2col():
        return TableStyle([
            ('BACKGROUND', (0, 0), (0, -1), GRIS_ETIQUETA),
            ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('TOPPADDING', (0, 0), (-1, -1), 2.5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
            ('LEFTPADDING', (0, 0), (-1, -1), 5),
            ('RIGHTPADDING', (0, 0), (-1, -1), 5),
        ])

    def banda(titulo):
        t = Table([[_p(titulo, st['banda'])]], colWidths=[ANCHO_UTIL])
        t.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, -1), GRIS_ETIQUETA),
            ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
            ('TOPPADDING', (0, 0), (-1, -1), 2.5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
        ]))
        return t

    # 2. Datos de la empresa
    emp_top = Table(
        [
            [_p('Empresa', st['label']), _p(lim(empresa.nombre, 120), st['valor'])],
            [_p('Domicilio', st['label']), _p(lim(empresa.domicilio, 150), st['valor'])],
        ],
        colWidths=[122, 434],
    )
    emp_top.setStyle(estilo_bloque_2col())

    emp_mid = Table(
        [
            [
                _p('Ciudad o población', st['label']),
                _p(lim(empresa.ciudad, 70), st['valor']),
                _p('Estado', st['label']),
                _p(lim(empresa.estado, 50), st['valor']),
            ],
            [
                _p('Teléfono (s)', st['label']),
                _p(lim(telefonos, 60), st['valor']),
                _p('E-mail', st['label']),
                _p(lim(empresa.correo_contacto, 80), st['valor']),
            ],
        ],
        colWidths=[122, 184, 58, 192],
    )
    emp_mid.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), GRIS_ETIQUETA),
        ('BACKGROUND', (2, 0), (2, -1), GRIS_ETIQUETA),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))

    emp_bot = Table(
        [
            [_p('Giro de la empresa', st['label']), _p(lim(empresa.giro.nombre if empresa.giro_id else '', 90), st['valor'])],
            [_p('Actividad de la empresa', st['label']), _p(lim(empresa.actividad_de_la_empresa, 150), st['valor'])],
            [_p('Tipo de empresa:', st['label']), _p(lim(tipo_empresa, 60), st['valor'])],
        ],
        colWidths=[122, 434],
    )
    emp_bot.setStyle(estilo_bloque_2col())

    # 3. Información sobre la vacante
    vac_row1 = Table(
        [[
            _p('Puesto a cubrir', st['label']),
            _p(lim(vacante.titulo, 110), st['valor']),
            _p('No. de candidatos', st['label']),
            _p(str(vacante.num_candidatos or 1), st['valor_center']),
        ]],
        colWidths=[112, 302, 92, 50],
    )
    vac_row1.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, 0), GRIS_ETIQUETA),
        ('BACKGROUND', (2, 0), (2, 0), GRIS_ETIQUETA),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))

    vac_row2 = Table(
        [[
            _p('Edad', st['label']),
            _p(lim(vacante.edad, 45), st['valor']),
            _p('Sexo', st['label']),
            _p(lim(sexo, 35), st['valor']),
            _p('Estado civil', st['label']),
            _p(lim(estado_civil, 35), st['valor']),
        ]],
        colWidths=[52, 134, 46, 114, 70, 140],
    )
    vac_row2.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, 0), GRIS_ETIQUETA),
        ('BACKGROUND', (2, 0), (2, 0), GRIS_ETIQUETA),
        ('BACKGROUND', (4, 0), (4, 0), GRIS_ETIQUETA),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))

    vac_exp = Table(
        [
            [_p('Experiencia', st['label']), _p(lim(vacante.experiencia, 180), st['valor'])],
            [_p('Conocimientos', st['label']), _p(lim(vacante.conocimientos, 200), st['valor'])],
            [_p('Persona que entrevista', st['label']), _p(lim(entrevistador, 100), st['valor'])],
        ],
        colWidths=[122, 434],
    )
    vac_exp.setStyle(estilo_bloque_2col())

    vac_sueldo = Table(
        [[
            _p('Sueldo inicial', st['label']),
            _p(_formatear_sueldo(vacante), st['valor']),
            _p('Horario de trabajo', st['label']),
            _p(lim(vacante.horario_trabajo, 90), st['valor']),
        ]],
        colWidths=[92, 148, 96, 220],
    )
    vac_sueldo.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, 0), GRIS_ETIQUETA),
        ('BACKGROUND', (2, 0), (2, 0), GRIS_ETIQUETA),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))

    vac_detalles = Table(
        [
            [_p('Habilidades:', st['label']), _p(lim(vacante.habilidades, 180), st['valor'])],
            [_p('Funciones y Actividades:', st['label']), _p(lim(vacante.responsabilidades, 220), st['valor'])],
            [_p('Idioma:', st['label']), _p(_formatear_idiomas(vacante, int(140 * factor_recorte)), st['valor'])],
            [_p('Transporte:', st['label']), _p(transporte, st['valor'])],
            [_p('Oferta Laboral:', st['label']), _p(oferta, st['valor'])],
        ],
        colWidths=[122, 434],
    )
    vac_detalles.setStyle(estilo_bloque_2col())

    # 4. Observaciones
    obs_box = Table(
        [[_p(lim(vacante.observaciones, 240, fallback='Sin observaciones.'), st['valor'])]],
        colWidths=[ANCHO_UTIL],
        rowHeights=[None],
    )
    obs_box.setStyle(TableStyle([
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))

    # 5. Cuadrícula 3x5 de candidatos validados por UTH
    postulaciones_validadas = list(
        vacante.postulaciones.select_related('egresado')
        .filter(estado__in=ESTADOS_POSTULACION_VALIDADA)
        .order_by('fecha_postulacion', 'id')
    )
    total_validados = len(postulaciones_validadas)
    folios = []
    for p in postulaciones_validadas[:15]:
        if p.egresado.folio_bolsa is not None:
            folios.append(str(p.egresado.folio_bolsa))
        elif p.egresado.matricula:
            folios.append(str(p.egresado.matricula))
        else:
            folios.append(str(p.egresado_id))

    grid_rows = []
    for r in range(3):
        fila = []
        for c in range(5):
            idx = r * 5 + c
            val = folios[idx] if idx < len(folios) else ''
            fila.append(_p('Folio', st['label_bold_center']))
            fila.append(_p(val, st['valor_center']))
        grid_rows.append(fila)

    grid_widths = [44, 67.2] * 5  # suma exacta = 556
    cand_grid = Table(grid_rows, colWidths=grid_widths, rowHeights=[16, 16, 16])
    cand_style = [
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 2),
        ('RIGHTPADDING', (0, 0), (-1, -1), 2),
    ]
    for col_idx in range(0, 10, 2):
        cand_style.append(('BACKGROUND', (col_idx, 0), (col_idx, -1), GRIS_ETIQUETA))
    cand_grid.setStyle(TableStyle(cand_style))

    # 6. Pie inferior
    nivel_texto = NIVEL_FORMATO_LABELS.get(vacante.nivel_estudios, vacante.nivel_estudios or 'N/A')
    tabla_nivel = Table(
        [[_p('Nivel de estudio', st['label_bold_center']), _p(nivel_texto, st['valor'])]],
        colWidths=[76, 100],
    )
    tabla_nivel.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, 0), GRIS_ETIQUETA),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
    ]))

    folio_fol_texto = str(vacante.folio_fol) if vacante.folio_fol is not None else 'Pendiente'
    tabla_claves = Table(
        [
            [_p('Clave de la vacante', st['label_bold_center']), _p(vacante.clave_vacante or 'N/A', st['valor_center'])],
            [_p('F.O.L.', st['label_bold_center']), _p(folio_fol_texto, st['valor_center'])],
        ],
        colWidths=[90, 96],
    )
    tabla_claves.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), GRIS_ETIQUETA),
        ('GRID', (0, 0), (-1, -1), 0.6, NEGRO),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
    ]))

    pie = Table(
        [[
            [
                tabla_nivel,
                Spacer(1, 4),
                _p('CÓDIGO: UTH-VN-DDE-F-DSBT/02', st['codigo']),
                _p('REVISIÓN: 1', st['codigo']),
            ],
            '',
            tabla_claves,
        ]],
        colWidths=[200, 170, 186],
    )
    pie.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ALIGN', (2, 0), (2, 0), 'RIGHT'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
    ]))

    story = [
        encabezado,
        Spacer(1, 3),
        banda('Datos de la empresa que ofrece la vacante'),
        emp_top,
        emp_mid,
        emp_bot,
        Spacer(1, 4),
        banda('Información sobre la vacante'),
        vac_row1,
        vac_row2,
        vac_exp,
        vac_sueldo,
        vac_detalles,
        Spacer(1, 4),
        banda('Observaciones'),
        obs_box,
        Spacer(1, 4),
        banda('Candidatos'),
        cand_grid,
    ]
    if total_validados > 15:
        story.append(Spacer(1, 2))
        story.append(
            _p(
                f'Nota: Se muestran los primeros 15 de {total_validados} candidatos validados '
                f'(+ {total_validados - 15} adicionales).',
                st['nota'],
            )
        )
    story.extend([
        Spacer(1, 6),
        pie,
    ])
    return story


def _medir_alto_story(story):
    total = 0.0
    for flowable in story:
        _, h = flowable.wrap(ANCHO_UTIL, ALTO_MAXIMO_CONTENIDO)
        total += h
    return total


def generar_pdf_formato_vacante(vacante):
    """
    Genera el PDF oficial UTH-VN-DDE-F-DSBT/02 REVISIÓN 1 en exactamente
    una hoja tamaño carta vertical.
    """
    story = None
    for factor in (1.0, 0.78, 0.58, 0.42, 0.28):
        candidato_story = _construir_story(vacante, factor_recorte=factor)
        if _medir_alto_story(candidato_story) <= ALTO_MAXIMO_CONTENIDO:
            story = candidato_story
            break
    if story is None:
        story = _construir_story(vacante, factor_recorte=0.2)

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=28,
        rightMargin=28,
        topMargin=24,
        bottomMargin=24,
        title=f'Formato de Vacante {vacante.clave_vacante}',
        author='Bolsa de Trabajo UTH',
        pageCompression=1,
    )
    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
