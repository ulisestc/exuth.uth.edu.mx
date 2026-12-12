from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken

from core.models import AreaEstudio, Carrera, Giro, Sector
from profiles.models import Egresado, Empresa
from vacantes.models import Vacante, Postulacion, Colocacion

User = get_user_model()


class ReportsUnitTestSuite(APITestCase):
    """
    Suite de Pruebas Unitarias para la app 'reports':
    - Dashboard de Business Intelligence con métricas en tiempo real.
    - Exportación a Excel (.xlsx) y PDF (.pdf) de Egresados, Vacantes, Postulaciones y Colocaciones.
    - Control de Acceso por Roles (RBAC): Exclusivo para Departamento de Desempeño de Egresados (admin_uth / soporte_ti).
    """

    def setUp(self):
        self.area = AreaEstudio.objects.create(nombre="Área Tecnológica")
        self.carrera = Carrera.objects.create(nombre="TI", abreviatura="TI", area=self.area)
        self.giro = Giro.objects.create(nombre="Software")
        self.sector = Sector.objects.create(nombre="Privado")

        # Usuarios
        self.admin = User.objects.create_user(
            email="admin_rep@uth.edu.mx", password="password123", rol="admin_uth", is_active=True
        )
        self.u_emp = User.objects.create_user(
            email="emp_rep@test.com", password="password123", rol="empresa", is_active=True
        )
        self.u_egr = User.objects.create_user(
            email="egr_rep@test.com", password="password123", rol="egresado", is_active=True
        )

        self.empresa = Empresa.objects.create(
            user=self.u_emp, nombre="Empresa Test", domicilio="Calle 1", correo_contacto="c@test.com",
            actividad_de_la_empresa="TI", giro=self.giro, sector=self.sector, status="aprobada"
        )
        self.egresado = Egresado.objects.create(
            user=self.u_egr, matricula="REP001", carrera=self.carrera, colocado=True, es_verificado_padron=True
        )
        self.vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Dev Python", status="aprobada",
            tipo_contratacion="tiempo_completo", modalidad="presencial", persona_contacto="Contacto"
        )
        self.postulacion = Postulacion.objects.create(
            vacante=self.vacante, egresado=self.egresado, estado="Aceptada"
        )
        self.colocacion = Colocacion.objects.create(
            egresado=self.egresado, vacante=self.vacante, registrado_por=self.admin
        )

        # Clientes HTTP (para RBAC de egresado usamos un usuario activo, ya que u_egr quedó inactivo al ser colocado)
        self.u_egr_activo = User.objects.create_user(
            email="egr_activo_rep@test.com", password="password123", rol="egresado", is_active=True
        )
        self.client_admin = APIClient()
        self.client_admin.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.admin).access_token}')

        self.client_empresa = APIClient()
        self.client_empresa.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.u_emp).access_token}')

        self.client_egresado = APIClient()
        self.client_egresado.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.u_egr_activo).access_token}')

    def test_dashboard_stats_ok(self):
        """HAPPY PATH: Dashboard devuelve estadísticas consolidadas a Admin UTH."""
        res = self.client_admin.get('/api/v1/reports/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('egresados', res.data)
        self.assertIn('vacantes', res.data)
        self.assertIn('postulaciones', res.data)
        self.assertEqual(res.data['egresados']['total'], 1)
        self.assertEqual(res.data['egresados']['colocados'], 1)
        self.assertEqual(res.data['egresados']['tasa_colocacion_porcentaje'], 100.0)

    def test_reporte_egresados_formatos(self):
        """HAPPY PATH: Reporte de egresados en JSON, Excel (.xlsx) y PDF."""
        # JSON
        res_json = self.client_admin.get('/api/v1/reports/egresados/')
        self.assertEqual(res_json.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_json.data), 1)

        # Excel
        res_xls = self.client_admin.get('/api/v1/reports/egresados/?format=excel')
        self.assertEqual(res_xls.status_code, status.HTTP_200_OK)
        self.assertIn('spreadsheetml.sheet', res_xls['Content-Type'])
        self.assertIn('.xlsx', res_xls['Content-Disposition'])

        # PDF
        res_pdf = self.client_admin.get('/api/v1/reports/egresados/?format=pdf')
        self.assertEqual(res_pdf.status_code, status.HTTP_200_OK)
        self.assertEqual(res_pdf['Content-Type'], 'application/pdf')
        self.assertIn('.pdf', res_pdf['Content-Disposition'])

    def test_reporte_vacantes_excel_y_pdf(self):
        """HAPPY PATH: Reporte de vacantes en Excel y PDF."""
        res_xls = self.client_admin.get('/api/v1/reports/vacantes/?format=excel')
        self.assertEqual(res_xls.status_code, status.HTTP_200_OK)

        res_pdf = self.client_admin.get('/api/v1/reports/vacantes/?format=pdf')
        self.assertEqual(res_pdf.status_code, status.HTTP_200_OK)

    def test_reporte_postulaciones_excel_y_pdf(self):
        """HAPPY PATH: Reporte de postulaciones en Excel y PDF."""
        res_xls = self.client_admin.get('/api/v1/reports/postulaciones/?format=excel')
        self.assertEqual(res_xls.status_code, status.HTTP_200_OK)

        res_pdf = self.client_admin.get('/api/v1/reports/postulaciones/?format=pdf')
        self.assertEqual(res_pdf.status_code, status.HTTP_200_OK)

    def test_reporte_colocaciones_excel_y_pdf(self):
        """HAPPY PATH: Reporte de colocaciones laborales en Excel y PDF."""
        res_xls = self.client_admin.get('/api/v1/reports/colocaciones/?format=excel')
        self.assertEqual(res_xls.status_code, status.HTTP_200_OK)

        res_pdf = self.client_admin.get('/api/v1/reports/colocaciones/?format=pdf')
        self.assertEqual(res_pdf.status_code, status.HTTP_200_OK)

    def test_reporte_empresas_excel_y_pdf(self):
        """HAPPY PATH: Directorio de empresas en Excel y PDF."""
        res_xls = self.client_admin.get('/api/v1/reports/empresas/?format=excel')
        self.assertEqual(res_xls.status_code, status.HTTP_200_OK)

        res_pdf = self.client_admin.get('/api/v1/reports/empresas/?format=pdf')
        self.assertEqual(res_pdf.status_code, status.HTTP_200_OK)

    def test_rbac_bloqueo_reportes_a_egresados_y_empresas(self):
        """SAD PATH / RBAC: Egresados y Empresas no tienen acceso a los reportes de la UTH (403 Forbidden)."""
        res_emp = self.client_empresa.get('/api/v1/reports/dashboard/')
        self.assertEqual(res_emp.status_code, status.HTTP_403_FORBIDDEN)

        res_egr = self.client_egresado.get('/api/v1/reports/dashboard/')
        self.assertEqual(res_egr.status_code, status.HTTP_403_FORBIDDEN)

    def test_meta_colocacion_mensual_unicidad_y_validaciones(self):
        """Paso 0.5: MetaColocacionMensual exige (anio, mes) único, mes entre 1 y 12 y meta >= 0."""
        from django.core.exceptions import ValidationError
        from django.db import IntegrityError, transaction
        from reports.models import MetaColocacionMensual

        meta_enero = MetaColocacionMensual(anio=2026, mes=1, meta=25)
        meta_enero.full_clean()
        meta_enero.save()
        self.assertEqual(str(meta_enero), "Meta 2026-01: 25")

        # meta=0 es válido
        meta_febrero = MetaColocacionMensual(anio=2026, mes=2, meta=0)
        meta_febrero.full_clean()
        meta_febrero.save()

        # Duplicado (anio, mes) -> IntegrityError
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                MetaColocacionMensual.objects.create(anio=2026, mes=1, meta=30)

        # mes fuera de rango (0 y 13) -> ValidationError en full_clean e IntegrityError en CheckConstraint
        for mes_invalido in (0, 13):
            invalida = MetaColocacionMensual(anio=2026, mes=mes_invalido, meta=10)
            with self.assertRaises(ValidationError):
                invalida.full_clean()
            with self.assertRaises(IntegrityError):
                with transaction.atomic():
                    MetaColocacionMensual.objects.create(anio=2026, mes=mes_invalido, meta=10)

        # meta negativa -> ValidationError en full_clean e IntegrityError en BD
        negativa = MetaColocacionMensual(anio=2026, mes=3, meta=-5)
        with self.assertRaises(ValidationError):
            negativa.full_clean()
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                MetaColocacionMensual.objects.create(anio=2026, mes=3, meta=-5)

    def test_caracterizacion_exportar_excel_cacei_intacto(self):
        """#19: El exporte CACEI existente /vacantes/colocaciones/exportar-excel/ se mantiene intacto."""
        from io import BytesIO
        import openpyxl

        res = self.client_admin.get('/api/v1/vacantes/colocaciones/exportar-excel/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('spreadsheetml.sheet', res['Content-Type'])
        wb = openpyxl.load_workbook(BytesIO(res.content))
        self.assertEqual(
            wb.sheetnames,
            ['Colocaciones_CACEI_ISO', 'Postulaciones_y_Filtro', 'Estadisticas_y_KPIs'],
        )

    def test_metas_colocacion_get_put_validaciones_y_rbac(self):
        """#19: GET/PUT /api/v1/reports/metas/?anio=2026 con defaults en 0, validaciones y RBAC."""
        client_anon = APIClient()
        self.assertEqual(client_anon.get('/api/v1/reports/metas/?anio=2026').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client_egresado.get('/api/v1/reports/metas/?anio=2026').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client_empresa.get('/api/v1/reports/metas/?anio=2026').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client_egresado.put('/api/v1/reports/metas/?anio=2026', {'metas': []}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # GET sin datos -> 12 meses en 0
        res_get = self.client_admin.get('/api/v1/reports/metas/?anio=2026')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(res_get.data['anio'], 2026)
        self.assertEqual(len(res_get.data['metas']), 12)
        self.assertEqual(res_get.data['meta_anual'], 0)

        # Validaciones: mes fuera de rango o meta negativa -> 400
        res_bad_mes = self.client_admin.put(
            '/api/v1/reports/metas/?anio=2026',
            {'metas': [{'mes': 13, 'meta': 5}]},
            format='json',
        )
        self.assertEqual(res_bad_mes.status_code, status.HTTP_400_BAD_REQUEST)

        res_bad_neg = self.client_admin.put(
            '/api/v1/reports/metas/?anio=2026',
            {'metas': [{'mes': 1, 'meta': -2}]},
            format='json',
        )
        self.assertEqual(res_bad_neg.status_code, status.HTTP_400_BAD_REQUEST)

        # PUT válido
        res_put = self.client_admin.put(
            '/api/v1/reports/metas/?anio=2026',
            {'anio': 2026, 'metas': [{'mes': 1, 'meta': 10}, {'mes': 2, 'meta': 15}]},
            format='json',
        )
        self.assertEqual(res_put.status_code, status.HTTP_200_OK)
        self.assertEqual(res_put.data['meta_anual'], 25)
        self.assertEqual(res_put.data['metas'][0]['meta'], 10)
        self.assertEqual(res_put.data['metas'][1]['meta'], 15)

    def test_resumen_bt_y_excel_oficial_anual(self):
        """#19: resumen-bt separa todos/bolsa/evento y colocados-anual-excel replica estructura oficial sin errores."""
        from datetime import timedelta
        from io import BytesIO
        import openpyxl
        from django.utils import timezone
        from events.models import Evento
        from reports.models import MetaColocacionMensual

        ahora = timezone.localtime(timezone.now())
        anio = ahora.year
        mes_idx = ahora.month - 1

        # Carrera con nivel TSU e IDGS para validar siglas y nivel
        self.carrera.abreviatura = 'IDGS'
        self.carrera.nivel = 'ING'
        self.carrera.save(update_fields=['abreviatura', 'nivel'])

        # Evento + segunda colocación por evento (TSU, mujer)
        evento = Evento.objects.create(
            nombre="Feria Anual BT", tipo_evento="feria_empleo",
            fecha_inicio=ahora, fecha_fin=ahora + timedelta(hours=4),
            lugar="UTH", descripcion="Feria", is_active=True,
        )
        carrera_tsu = Carrera.objects.create(nombre="Mecatrónica TSU", abreviatura="MEI", nivel="TSU", area=self.area)
        u_egr2 = User.objects.create_user(
            email="egr_ev_rep@uth.edu.mx", password="Pass123!",
            nombres="Ana", apellido_paterno="López", apellido_materno="Díaz",
            rol="egresado", is_active=True,
        )
        eg2 = Egresado.objects.create(
            user=u_egr2, matricula="3522009988", curp="CURPREP00000000099",
            carrera=carrera_tsu, nivel_estudios="TSU", genero="F", es_verificado_padron=True,
        )
        vac_ev = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Técnico TSU",
            status="aprobada", origen="evento", evento=evento, nivel_estudios="TSU",
            tipo_contratacion="tiempo_completo", modalidad="presencial", persona_contacto="RH",
        )
        Colocacion.objects.create(
            egresado=eg2, vacante=vac_ev, evento=evento, registrado_por=self.admin
        )
        MetaColocacionMensual.objects.create(anio=anio, mes=ahora.month, meta=4)

        # Resumen todos vs bolsa vs evento
        res_todos = self.client_admin.get(f'/api/v1/reports/resumen-bt/?anio={anio}&origen=todos')
        self.assertEqual(res_todos.status_code, status.HTTP_200_OK)
        self.assertEqual(res_todos.data['totales']['colocados_mes'][mes_idx], 2)
        self.assertEqual(res_todos.data['totales']['metas_mes'][mes_idx], 4)
        self.assertEqual(res_todos.data['totales']['avance_mes'][mes_idx], 50.0)

        res_bolsa = self.client_admin.get(f'/api/v1/reports/resumen-bt/?anio={anio}&origen=bolsa')
        self.assertEqual(res_bolsa.status_code, status.HTTP_200_OK)
        self.assertEqual(res_bolsa.data['totales']['colocados_mes'][mes_idx], 1)

        res_evento = self.client_admin.get(f'/api/v1/reports/resumen-bt/?anio={anio}&origen=evento')
        self.assertEqual(res_evento.status_code, status.HTTP_200_OK)
        self.assertEqual(res_evento.data['totales']['colocados_mes'][mes_idx], 1)

        # RBAC en Excel BT
        client_anon = APIClient()
        url_excel = f'/api/v1/reports/colocados-anual-excel/?anio={anio}&origen=todos'
        self.assertEqual(client_anon.get(url_excel).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client_egresado.get(url_excel).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client_empresa.get(url_excel).status_code, status.HTTP_403_FORBIDDEN)

        res_xls = self.client_admin.get(url_excel)
        self.assertEqual(res_xls.status_code, status.HTTP_200_OK)
        self.assertIn('spreadsheetml.sheet', res_xls['Content-Type'])

        wb = openpyxl.load_workbook(BytesIO(res_xls.content))
        self.assertEqual(wb.sheetnames, [f'BT {anio}', 'Sectores'])

        ws = wb[f'BT {anio}']
        self.assertEqual(ws['A1'].value, 'Número de egresados colocados mediante la bolsa de trabajo:')
        self.assertEqual(ws['A2'].value, 'MES')
        self.assertEqual(ws['N2'].value, 'SUBTOTAL')
        self.assertEqual(ws['A3'].value, 'Número de Vacantes registradas en BT para Maestría')
        self.assertEqual(ws['A7'].value, 'Número de Vacantes registradas en BT para TSU')
        self.assertEqual(ws['A11'].value, 'Número de Vacantes registradas en BT para ING/LIC')
        self.assertEqual(ws['N3'].value, '=SUM(B3:M3)')
        self.assertEqual(ws['B15'].value, '=B6+B10+B14')
        self.assertEqual(ws['A16'].value, 'META')
        self.assertEqual(ws['A17'].value, 'AVANCE')
        self.assertEqual(ws['B17'].value, '=IF(B16>0,B15/B16,0)')
        self.assertEqual(ws['B17'].number_format, '0%')
        self.assertEqual(ws['A19'].value, 'IMPACTO:')
        self.assertIn('bolsa de trabajo institucional', ws['B19'].value)
        self.assertEqual(ws['A21'].value, 'Relación de personas egresadas colocadas por bolsa de trabajo')

        # Verificar ausencia total de #REF! o #DIV/0! y matrícula en formato '@'
        encontro_matricula = False
        bloques_total = 0
        for row in ws.iter_rows(min_row=22):
            if row[0].value == 'TOTAL':
                bloques_total += 1
                self.assertTrue(str(row[1].value).startswith('=COUNTA('))
            if str(row[4].value) == '3522009988':
                encontro_matricula = True
                self.assertEqual(row[4].number_format, '@')
                self.assertEqual(row[5].value, 'MEI')
                self.assertEqual(row[6].value, 'X')
                self.assertEqual(row[9].value, 'X')
            for celda in row:
                if isinstance(celda.value, str):
                    self.assertNotIn('#REF!', celda.value)
                    self.assertNotIn('#DIV/0!', celda.value)

        self.assertEqual(bloques_total, 12)
        self.assertTrue(encontro_matricula)

        # Verificar bloque sin datos lleva exactamente 10 filas numeradas vacías (ej. un mes != ahora.month)
        mes_sin_datos = 'ENERO' if ahora.month != 1 else 'FEBRERO'
        fila_mes = next(r[0].row for r in ws.iter_rows(min_row=22) if r[0].value == mes_sin_datos)
        self.assertEqual(ws.cell(fila_mes + 1, 1).value, 1)
        self.assertEqual(ws.cell(fila_mes + 10, 1).value, 10)
        self.assertEqual(ws.cell(fila_mes + 11, 1).value, 'TOTAL')

        ws_sec = wb['Sectores']
        self.assertEqual(ws_sec['A1'].value, 'No.')
        self.assertEqual(ws_sec['B1'].value, 'SECTOR')
        self.assertEqual(ws_sec.max_row, 16)
        self.assertEqual(ws_sec['B2'].value, 'AGROINDUSTRIA')
        self.assertEqual(ws_sec['B16'].value, 'TEXTIL')

