from io import BytesIO

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .metrics import MESES_CORTOS, MESES_LARGOS, calcular_resumen_bt_anual


TEXTO_IMPACTO_OFICIAL = (
    'A través de la operación del servicio gratuito de la bolsa de trabajo institucional '
    'se impulsa la inserción laboral de nuestros egresados y egresadas en el mercado laboral, '
    'además, se fortalece el vínculo con el sector productivo atendiendo sus necesidades de '
    'capital humano y coadyuvando al desarrollo económico del estado.'
)

_THIN = Side(style='thin', color='000000')
_BORDE_COMPLETO = Border(left=_THIN, right=_THIN, top=_THIN, bottom=_THIN)

_FILL_TITULO = PatternFill(start_color='D9EDF7', end_color='D9EDF7', fill_type='solid')
_FILL_HEADER = PatternFill(start_color='DEEAF6', end_color='DEEAF6', fill_type='solid')
_FILL_MAESTRIA = PatternFill(start_color='EA9999', end_color='EA9999', fill_type='solid')
_FILL_TSU = PatternFill(start_color='FFD966', end_color='FFD966', fill_type='solid')
_FILL_ING_LIC = PatternFill(start_color='00FFFF', end_color='00FFFF', fill_type='solid')
_FILL_IMPACTO = PatternFill(start_color='BDD6EE', end_color='BDD6EE', fill_type='solid')

_FONT_TITULO = Font(name='Arial', size=11, bold=True, color='333333')
_FONT_BOLD = Font(name='Calibri', size=11, bold=True, color='000000')
_FONT_NUM_GRANDE = Font(name='Calibri', size=20, bold=False, color='000000')
_FONT_NORMAL = Font(name='Calibri', size=11, bold=False, color='000000')

_ALIGN_CENTER = Alignment(horizontal='center', vertical='center', wrap_text=True)
_ALIGN_LEFT_WRAP = Alignment(horizontal='left', vertical='center', wrap_text=True)


def _estilizar_rango(ws, fila_ini, col_ini, fila_fin, col_fin, font=None, fill=None, alignment=None, border=_BORDE_COMPLETO):
    for r in range(fila_ini, fila_fin + 1):
        for c in range(col_ini, col_fin + 1):
            celda = ws.cell(row=r, column=c)
            if font is not None:
                celda.font = font
            if fill is not None:
                celda.fill = fill
            if alignment is not None:
                celda.alignment = alignment
            if border is not None:
                celda.border = border


def generar_excel_bt_anual(anio: int, origen: str = 'todos') -> bytes:
    """
    Genera por código el archivo Excel oficial anual de Bolsa de Trabajo UTH
    replicando estructura, etiquetas, fórmulas y hojas de COLOCADOS BT DE 2026_Ok.xlsx
    sin contener datos personales fijos.
    """
    resumen = calcular_resumen_bt_anual(anio=anio, origen=origen)
    indicadores = resumen['indicadores']
    metas = resumen['totales']['metas_mes']
    desglose_mensual = resumen['desglose_mensual']
    sectores = resumen['sectores']

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = f'BT {anio}'

    # Anchos de columna equivalentes a la plantilla oficial
    anchos = {
        'A': 28.5,
        'B': 11.0,
        'C': 25.0,
        'D': 14.0,
        'E': 18.0,
        'F': 12.0,
        'G': 9.5,
        'H': 10.5,
        'I': 10.5,
        'J': 10.5,
        'K': 14.0,
        'L': 14.0,
        'M': 16.5,
        'N': 23.0,
    }
    for col_letra, ancho in anchos.items():
        ws.column_dimensions[col_letra].width = ancho

    # Fila 1: Título superior
    ws.merge_cells('A1:N1')
    ws['A1'] = 'Número de egresados colocados mediante la bolsa de trabajo:'
    _estilizar_rango(ws, 1, 1, 1, 14, font=_FONT_TITULO, fill=_FILL_TITULO, alignment=_ALIGN_CENTER)
    ws.row_dimensions[1].height = 22

    # Fila 2: Encabezado de meses
    ws['A2'] = 'MES'
    for i, mes_corto in enumerate(MESES_CORTOS, start=2):
        ws.cell(row=2, column=i, value=mes_corto)
    ws['N2'] = 'SUBTOTAL'
    _estilizar_rango(ws, 2, 1, 2, 14, font=_FONT_BOLD, fill=_FILL_HEADER, alignment=_ALIGN_CENTER)
    ws.row_dimensions[2].height = 20

    # Filas 3-14: Bloques Maestría (3-6), TSU (7-10), ING/LIC (11-14)
    bloques_nivel = [
        ('MTRIA', 'Maestría', _FILL_MAESTRIA, 3),
        ('TSU', 'TSU', _FILL_TSU, 7),
        ('ING_LIC', 'ING/LIC', _FILL_ING_LIC, 11),
    ]
    for clave_nivel, etiqueta_nivel, fill_nivel, fila_inicio in bloques_nivel:
        datos_nivel = indicadores[clave_nivel]
        filas_def = [
            (f'Número de Vacantes registradas en BT para {etiqueta_nivel}', datos_nivel['vacantes_registradas']),
            (f'Número de Nuevas Vacantes registradas en BT para {etiqueta_nivel}', datos_nivel['vacantes_nuevas']),
            (f'Número de postulantes para Vacantes registradas de {etiqueta_nivel}', datos_nivel['postulantes']),
            (f'Egresados y egresadas\ncolocados por\nBT de nivel\n{etiqueta_nivel}', datos_nivel['colocados']),
        ]
        for offset, (etiqueta_fila, serie) in enumerate(filas_def):
            r = fila_inicio + offset
            ws.cell(row=r, column=1, value=etiqueta_fila)
            ws.cell(row=r, column=1).font = _FONT_BOLD
            ws.cell(row=r, column=1).fill = fill_nivel
            ws.cell(row=r, column=1).alignment = _ALIGN_LEFT_WRAP
            ws.cell(row=r, column=1).border = _BORDE_COMPLETO

            for idx_mes, valor in enumerate(serie):
                col = idx_mes + 2
                celda = ws.cell(row=r, column=col, value=int(valor))
                celda.font = _FONT_NUM_GRANDE
                celda.fill = fill_nivel
                celda.alignment = _ALIGN_CENTER
                celda.border = _BORDE_COMPLETO

            celda_sub = ws.cell(row=r, column=14, value=f'=SUM(B{r}:M{r})')
            celda_sub.font = _FONT_NUM_GRANDE
            celda_sub.fill = fill_nivel
            celda_sub.alignment = _ALIGN_CENTER
            celda_sub.border = _BORDE_COMPLETO
            ws.row_dimensions[r].height = 46 if offset == 3 else 30

    # Fila 15: Total colocados
    ws['A15'] = 'Egresados y egresadas\ncolocados\nmediante la\nbolsa de\ntrabajo'
    ws['A15'].font = _FONT_BOLD
    ws['A15'].alignment = _ALIGN_LEFT_WRAP
    ws['A15'].border = _BORDE_COMPLETO
    for col in range(2, 14):
        col_letra = get_column_letter(col)
        c = ws.cell(row=15, column=col, value=f'={col_letra}6+{col_letra}10+{col_letra}14')
        c.font = _FONT_NUM_GRANDE
        c.alignment = _ALIGN_CENTER
        c.border = _BORDE_COMPLETO
    ws['N15'] = '=SUM(B15:M15)'
    ws['N15'].font = _FONT_NUM_GRANDE
    ws['N15'].alignment = _ALIGN_CENTER
    ws['N15'].border = _BORDE_COMPLETO
    ws.row_dimensions[15].height = 66

    # Fila 16: META
    ws['A16'] = 'META'
    for idx_mes, meta_val in enumerate(metas):
        ws.cell(row=16, column=idx_mes + 2, value=int(meta_val))
    ws['N16'] = '=SUM(B16:M16)'
    _estilizar_rango(ws, 16, 1, 16, 14, font=_FONT_BOLD, fill=_FILL_HEADER, alignment=_ALIGN_CENTER)
    ws.row_dimensions[16].height = 22

    # Fila 17: AVANCE
    ws['A17'] = 'AVANCE'
    ws['A17'].font = _FONT_BOLD
    ws['A17'].alignment = _ALIGN_CENTER
    ws['A17'].border = _BORDE_COMPLETO
    for col in range(2, 15):
        col_letra = get_column_letter(col)
        c = ws.cell(row=17, column=col, value=f'=IF({col_letra}16>0,{col_letra}15/{col_letra}16,0)')
        c.font = _FONT_BOLD
        c.alignment = _ALIGN_CENTER
        c.number_format = '0%'
        c.border = _BORDE_COMPLETO
    ws.row_dimensions[17].height = 22

    # Fila 19: IMPACTO
    ws['A19'] = 'IMPACTO:'
    ws['A19'].font = _FONT_BOLD
    ws['A19'].fill = _FILL_IMPACTO
    ws['A19'].alignment = _ALIGN_CENTER
    ws['A19'].border = _BORDE_COMPLETO

    ws.merge_cells('B19:N19')
    ws['B19'] = TEXTO_IMPACTO_OFICIAL
    _estilizar_rango(ws, 19, 2, 19, 14, font=_FONT_NORMAL, alignment=_ALIGN_LEFT_WRAP)
    ws.row_dimensions[19].height = 42

    # Fila 21: Título de relación de personas colocadas
    ws.merge_cells('A21:N21')
    ws['A21'] = 'Relación de personas egresadas colocadas por bolsa de trabajo'
    _estilizar_rango(ws, 21, 1, 21, 14, font=_FONT_TITULO, fill=_FILL_TITULO, alignment=_ALIGN_CENTER)
    ws.row_dimensions[21].height = 22

    # Desde fila 22: 12 bloques mensuales contiguos (ENERO..DICIEMBRE)
    fila_actual = 22
    for idx_mes, nombre_mes in enumerate(MESES_LARGOS):
        # Encabezado del bloque mensual
        ws.cell(row=fila_actual, column=1, value=nombre_mes)
        ws.merge_cells(start_row=fila_actual, start_column=2, end_row=fila_actual, end_column=4)
        ws.cell(row=fila_actual, column=2, value='NOMBRE DEL EGRESADO O EGRESADA')
        ws.cell(row=fila_actual, column=5, value='MATRÍCULA')
        ws.cell(row=fila_actual, column=6, value='CARRERA')
        ws.cell(row=fila_actual, column=7, value='TSU')
        ws.cell(row=fila_actual, column=8, value='ING/LIC')
        ws.cell(row=fila_actual, column=9, value='HOMBRE')
        ws.cell(row=fila_actual, column=10, value='MUJER')
        ws.merge_cells(start_row=fila_actual, start_column=11, end_row=fila_actual, end_column=13)
        ws.cell(row=fila_actual, column=11, value='NOMBRE DE LA EMPRESA')
        ws.cell(row=fila_actual, column=14, value='SECTOR')
        _estilizar_rango(ws, fila_actual, 1, fila_actual, 14, font=_FONT_BOLD, fill=_FILL_HEADER, alignment=_ALIGN_CENTER)
        ws.row_dimensions[fila_actual].height = 20
        fila_actual += 1

        registros_mes = desglose_mensual[idx_mes]
        total_filas_bloque = len(registros_mes) if registros_mes else 10
        fila_ini_datos = fila_actual

        for i in range(total_filas_bloque):
            r = fila_actual
            ws.cell(row=r, column=1, value=i + 1)
            ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
            ws.merge_cells(start_row=r, start_column=11, end_row=r, end_column=13)

            if i < len(registros_mes):
                item = registros_mes[i]
                ws.cell(row=r, column=2, value=item['nombre'])

                celda_mat = ws.cell(row=r, column=5, value=str(item['matricula']))
                celda_mat.number_format = '@'

                ws.cell(row=r, column=6, value=item['carrera_siglas'])
                if item['nivel_bt'] == 'TSU':
                    ws.cell(row=r, column=7, value='X')
                elif item['nivel_bt'] == 'ING_LIC':
                    ws.cell(row=r, column=8, value='X')

                if item['genero'] == 'M':
                    ws.cell(row=r, column=9, value='X')
                elif item['genero'] == 'F':
                    ws.cell(row=r, column=10, value='X')

                ws.cell(row=r, column=11, value=item['empresa'])
                ws.cell(row=r, column=14, value=item['sector'])
            else:
                ws.cell(row=r, column=5).number_format = '@'

            _estilizar_rango(ws, r, 1, r, 14, font=_FONT_NORMAL, alignment=_ALIGN_CENTER)
            ws.cell(row=r, column=2).alignment = _ALIGN_LEFT_WRAP
            ws.cell(row=r, column=11).alignment = _ALIGN_LEFT_WRAP
            ws.row_dimensions[r].height = 19
            fila_actual += 1

        fila_fin_datos = fila_actual - 1

        # Fila TOTAL del mes
        r_tot = fila_actual
        ws.cell(row=r_tot, column=1, value='TOTAL')
        ws.merge_cells(start_row=r_tot, start_column=2, end_row=r_tot, end_column=4)
        ws.cell(row=r_tot, column=2, value=f'=COUNTA(B{fila_ini_datos}:D{fila_fin_datos})')
        for col_idx in (7, 8, 9, 10, 14):
            col_letra = get_column_letter(col_idx)
            ws.cell(row=r_tot, column=col_idx, value=f'=COUNTA({col_letra}{fila_ini_datos}:{col_letra}{fila_fin_datos})')
        ws.merge_cells(start_row=r_tot, start_column=11, end_row=r_tot, end_column=13)
        ws.cell(row=r_tot, column=11, value=f'=COUNTA(K{fila_ini_datos}:M{fila_fin_datos})')

        _estilizar_rango(ws, r_tot, 1, r_tot, 14, font=_FONT_BOLD, fill=_FILL_HEADER, alignment=_ALIGN_CENTER)
        ws.row_dimensions[r_tot].height = 20
        fila_actual += 1

    # Hoja 2: Sectores
    ws_sec = wb.create_sheet(title='Sectores')
    ws_sec.column_dimensions['A'].width = 10.5
    ws_sec.column_dimensions['B'].width = 36.0
    ws_sec['A1'] = 'No.'
    ws_sec['B1'] = 'SECTOR'
    _estilizar_rango(ws_sec, 1, 1, 1, 2, font=_FONT_BOLD, fill=_FILL_HEADER, alignment=_ALIGN_CENTER)
    ws_sec.row_dimensions[1].height = 20

    for idx_sec, nombre_sec in enumerate(sectores, start=1):
        r = idx_sec + 1
        ws_sec.cell(row=r, column=1, value=idx_sec)
        ws_sec.cell(row=r, column=2, value=nombre_sec)
        _estilizar_rango(ws_sec, r, 1, r, 2, font=_FONT_NORMAL, alignment=_ALIGN_CENTER)
        ws_sec.cell(row=r, column=2).alignment = _ALIGN_LEFT_WRAP
        ws_sec.row_dimensions[r].height = 19

    out = BytesIO()
    wb.save(out)
    return out.getvalue()
