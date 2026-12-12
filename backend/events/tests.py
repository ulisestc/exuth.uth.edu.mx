from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken
from django.utils import timezone
from datetime import timedelta
from events.models import Evento

User = get_user_model()


class EventsUnitTestSuite(APITestCase):
    """
    Suite de Pruebas Unitarias completas para la App 'events':
    - Creación y edición de Eventos por Administradores (Happy Path)
    - Lectura pública/autenticada de Eventos para Egresados y Empresas
    - Control de Acceso por Roles (RBAC: Egresados y Empresas no pueden crear o editar eventos)
    """

    def setUp(self):
        # 1. Usuarios
        self.admin = User.objects.create_user(
            email="admin@test.com", password="Pass123!", nombres="Admin", rol="admin_uth", is_active=True
        )
        self.egresado = User.objects.create_user(
            email="egresado@test.com", password="Pass123!", nombres="Juan", rol="egresado", is_active=True
        )

        # 2. Clientes HTTP
        self.client_admin = APIClient()
        self.client_admin.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.admin).access_token}')

        self.client_egresado = APIClient()
        self.client_egresado.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.egresado).access_token}')

    def test_happy_crear_evento_por_admin(self):
        """HAPPY PATH: Administrador crea un evento institucional válidamente en /api/v1/events/."""
        inicio = timezone.now() + timedelta(days=5)
        fin = inicio + timedelta(hours=4)

        payload = {
            "nombre": "Feria Virtual de Empleo UTH 2026",
            "tipo_evento": "feria_empleo",
            "fecha_inicio": inicio.isoformat(),
            "fecha_fin": fin.isoformat(),
            "lugar": "Auditorio Principal / Transmisión Virtual",
            "descripcion": "Encuentro de vinculación profesional con empresas del estado.",
            "is_active": True
        }

        response = self.client_admin.post('/api/v1/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Evento.objects.count(), 1)

    def test_happy_listar_eventos_por_egresado(self):
        """HAPPY PATH: Egresado consulta el listado de eventos programados en /api/v1/events/."""
        inicio = timezone.now() + timedelta(days=2)
        Evento.objects.create(
            nombre="Taller de CV Exitoso",
            tipo_evento="taller",
            fecha_inicio=inicio,
            fecha_fin=inicio + timedelta(hours=2),
            lugar="Sala B",
            descripcion="Taller práctico de redacción de currículum.",
            is_active=True
        )

        response = self.client_egresado.get('/api/v1/events/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(len(response.data['results']) >= 1)

    def test_sad_path_rbac_egresado_no_puede_crear_evento(self):
        """SAD PATH / RBAC: Egresado intenta crear un evento -> 403 Forbidden."""
        inicio = timezone.now() + timedelta(days=1)
        payload = {
            "nombre": "Evento No Autorizado",
            "tipo_evento": "conferencia",
            "fecha_inicio": inicio.isoformat(),
            "fecha_fin": (inicio + timedelta(hours=2)).isoformat(),
            "lugar": "Aula 1",
            "descripcion": "Descripción sin permisos.",
            "is_active": True
        }

        response = self.client_egresado.post('/api/v1/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_sad_path_anonimo_no_puede_consultar_eventos(self):
        """Requerimiento #20: toda consulta anonima a eventos debe devolver 401 Unauthorized."""
        inicio = timezone.now() + timedelta(days=3)
        evento = Evento.objects.create(
            nombre="Feria Privada UTH",
            tipo_evento="feria_empleo",
            fecha_inicio=inicio,
            fecha_fin=inicio + timedelta(hours=3),
            lugar="Auditorio UTH",
            descripcion="Evento exclusivo para comunidad registrada.",
            is_active=True,
        )
        client_anon = APIClient()

        res_list = client_anon.get('/api/v1/events/')
        res_detail = client_anon.get(f'/api/v1/events/{evento.id}/')

        self.assertEqual(res_list.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(res_detail.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_contrato_exacto_events_no_expone_empresas_participantes(self):
        """Paso 0.5: /api/v1/events/ conserva el conjunto exacto de claves y no expone empresas_participantes."""
        from core.models import Giro, Sector
        from profiles.models import Empresa

        giro = Giro.objects.create(nombre="Tecnología")
        sector = Sector.objects.create(nombre="Privado")
        u_emp = User.objects.create_user(
            email="emp_ev@test.com", password="Pass123!", nombres="Emp", rol="empresa", is_active=True
        )
        empresa = Empresa.objects.create(
            user=u_emp,
            nombre="Empresa Participante SA",
            domicilio="Calle 1",
            correo_contacto="emp_ev@test.com",
            actividad_de_la_empresa="Manufactura",
            giro=giro,
            sector=sector,
            nombre_contacto="Contacto",
            cargo_contacto="RH",
        )

        inicio = timezone.now() + timedelta(days=4)
        evento = Evento.objects.create(
            nombre="Feria Industrial UTH",
            tipo_evento="feria_empleo",
            fecha_inicio=inicio,
            fecha_fin=inicio + timedelta(hours=5),
            lugar="Explanada UTH",
            descripcion="Feria presencial de vinculación.",
            is_active=True,
        )
        evento.empresas_participantes.add(empresa)

        claves_esperadas_lista = {'count', 'next', 'previous', 'results'}
        claves_esperadas_evento = {
            'id',
            'nombre',
            'tipo_evento',
            'fecha_inicio',
            'fecha_fin',
            'lugar',
            'descripcion',
            'is_active',
        }

        for cliente in (self.client_egresado, self.client_admin):
            res_list = cliente.get('/api/v1/events/')
            self.assertEqual(res_list.status_code, status.HTTP_200_OK)
            self.assertEqual(set(res_list.data.keys()), claves_esperadas_lista)
            self.assertEqual(set(res_list.data['results'][0].keys()), claves_esperadas_evento)
            self.assertNotIn('empresas_participantes', res_list.data['results'][0])

            res_detail = cliente.get(f'/api/v1/events/{evento.id}/')
            self.assertEqual(res_detail.status_code, status.HTTP_200_OK)
            self.assertEqual(set(res_detail.data.keys()), claves_esperadas_evento)
            self.assertNotIn('empresas_participantes', res_detail.data)

    def test_rbac_endpoints_operacion_evento(self):
        """#17: Endpoints de operación manual solo permiten admin_uth/soporte_ti (401 anónimo, 403 egresado/empresa)."""
        from core.models import Giro, Sector
        from profiles.models import Empresa

        giro = Giro.objects.create(nombre="Automotriz")
        sector = Sector.objects.create(nombre="Privado")
        u_emp = User.objects.create_user(
            email="emp_rbac_ev@test.com", password="Pass123!", nombres="Emp", rol="empresa", is_active=True
        )
        Empresa.objects.create(
            user=u_emp, nombre="Emp RBAC", domicilio="Calle 1", correo_contacto="emp_rbac_ev@test.com",
            actividad_de_la_empresa="Manufactura", giro=giro, sector=sector,
            nombre_contacto="Contacto", cargo_contacto="RH",
        )
        client_emp = APIClient()
        client_emp.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(u_emp).access_token}')
        client_anon = APIClient()

        inicio = timezone.now() + timedelta(days=5)
        evento = Evento.objects.create(
            nombre="Feria RBAC", tipo_evento="feria_empleo",
            fecha_inicio=inicio, fecha_fin=inicio + timedelta(hours=4),
            lugar="UTH", descripcion="Prueba RBAC", is_active=True,
        )

        rutas_get = [
            '/api/v1/events/resumen-operacion/',
            f'/api/v1/events/{evento.id}/operacion/',
        ]
        rutas_post = [
            f'/api/v1/events/{evento.id}/empresas/',
            f'/api/v1/events/{evento.id}/vacantes/',
            f'/api/v1/events/{evento.id}/postulaciones/',
            f'/api/v1/events/{evento.id}/confirmar-contratado/',
        ]

        for url in rutas_get:
            self.assertEqual(client_anon.get(url).status_code, status.HTTP_401_UNAUTHORIZED)
            self.assertEqual(self.client_egresado.get(url).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(client_emp.get(url).status_code, status.HTTP_403_FORBIDDEN)

        for url in rutas_post:
            self.assertEqual(client_anon.post(url, {}, format='json').status_code, status.HTTP_401_UNAUTHORIZED)
            self.assertEqual(self.client_egresado.post(url, {}, format='json').status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(client_emp.post(url, {}, format='json').status_code, status.HTTP_403_FORBIDDEN)

    def test_flujo_completo_operacion_manual_evento(self):
        """#17: Vinculación/alta empresa, vacante de evento, postulación sin CV y confirmación de contratación."""
        from core.models import AreaEstudio, Carrera, Giro, Sector
        from profiles.models import Egresado, Empresa
        from vacantes.models import Colocacion, Postulacion, Vacante

        area = AreaEstudio.objects.create(nombre="Ingeniería Industrial")
        carrera = Carrera.objects.create(nombre="Mecatrónica", abreviatura="IMECA", nivel="ING", area=area)
        giro = Giro.objects.create(nombre="Manufactura")
        sector = Sector.objects.create(nombre="Privado")

        u_emp_exist = User.objects.create_user(
            email="emp_exist@test.com", password="Pass123!", nombres="Emp1", rol="empresa", is_active=True
        )
        emp_exist = Empresa.objects.create(
            user=u_emp_exist, nombre="Empresa Existente SA", domicilio="Av 1",
            correo_contacto="emp_exist@test.com", actividad_de_la_empresa="Autopartes",
            giro=giro, sector=sector, nombre_contacto="Ana", cargo_contacto="RH", status="aprobada",
        )

        # Egresado elegible SIN CV
        eg_ok = Egresado.objects.create(
            user=self.egresado, matricula="35220001", curp="CURPEVOK0000000001",
            carrera=carrera, es_verificado_padron=True, activo_bolsa=True,
        )
        # Egresado inactivo
        u_inactivo = User.objects.create_user(
            email="egr_inact@test.com", password="Pass123!", nombres="Inact", rol="egresado", is_active=False
        )
        eg_inactivo = Egresado.objects.create(
            user=u_inactivo, matricula="35220002", curp="CURPEVINACT0000002",
            carrera=carrera, es_verificado_padron=True, activo_bolsa=False, motivo_inactividad="manual",
        )
        # Egresado no verificado en padrón
        u_sin_padron = User.objects.create_user(
            email="egr_nopad@test.com", password="Pass123!", nombres="SinPad", rol="egresado", is_active=True
        )
        eg_sin_padron = Egresado.objects.create(
            user=u_sin_padron, matricula="35220003", curp="CURPEVNOPAD0000003",
            carrera=carrera, es_verificado_padron=False, activo_bolsa=True,
        )

        inicio = timezone.now() + timedelta(days=2)
        evento = Evento.objects.create(
            nombre="Feria Presencial UTH", tipo_evento="feria_empleo",
            fecha_inicio=inicio, fecha_fin=inicio + timedelta(hours=6),
            lugar="Explanada UTH", descripcion="Reclutamiento directo.", is_active=True,
        )

        # 1. Vincular empresa existente y rechazar duplicado
        res_vinc = self.client_admin.post(
            f'/api/v1/events/{evento.id}/empresas/', {'empresa_id': emp_exist.id}, format='json'
        )
        self.assertEqual(res_vinc.status_code, status.HTTP_201_CREATED)
        res_dup = self.client_admin.post(
            f'/api/v1/events/{evento.id}/empresas/', {'empresa_id': emp_exist.id}, format='json'
        )
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Alta rápida de empresa nueva
        res_alta = self.client_admin.post(
            f'/api/v1/events/{evento.id}/empresas/',
            {
                'crear_nueva': True,
                'nombre': 'Industrias Huejotzingo SA',
                'correo_contacto': 'rh@indhuejotzingo.com',
                'domicilio': 'Parque Industrial Km 12',
                'ciudad': 'Huejotzingo',
                'estado': 'Puebla',
                'actividad_de_la_empresa': 'Maquinados industriales',
                'tipo_empresa': 'PRIVADA',
                'giro': giro.id,
                'sector': sector.id,
                'nombre_contacto': 'Carlos Pérez',
                'cargo_contacto': 'Gerente RH',
            },
            format='json',
        )
        self.assertEqual(res_alta.status_code, status.HTTP_201_CREATED)
        emp_nueva_id = res_alta.data['empresa']['id']

        # 3. Registrar vacante manual ligada al evento
        res_vac = self.client_admin.post(
            f'/api/v1/events/{evento.id}/vacantes/',
            {
                'empresa': emp_nueva_id,
                'titulo': 'Supervisor de Producción',
                'area_estudio': area.id,
                'nivel_estudios': 'ING_LIC',
                'num_candidatos': 2,
            },
            format='json',
        )
        self.assertEqual(res_vac.status_code, status.HTTP_201_CREATED)
        vac = Vacante.objects.get(pk=res_vac.data['vacante']['id'])
        self.assertEqual(vac.origen, 'evento')
        self.assertEqual(vac.evento_id, evento.id)
        self.assertEqual(vac.status, 'aprobada')
        self.assertIsNotNone(vac.folio_fol)

        # 4. Postular egresados: rechazar inactivo y no verificado; aceptar activo sin CV
        res_p_inact = self.client_admin.post(
            f'/api/v1/events/{evento.id}/postulaciones/',
            {'vacante': vac.id, 'egresado': eg_inactivo.id},
            format='json',
        )
        self.assertEqual(res_p_inact.status_code, status.HTTP_400_BAD_REQUEST)

        res_p_nopad = self.client_admin.post(
            f'/api/v1/events/{evento.id}/postulaciones/',
            {'vacante': vac.id, 'egresado': eg_sin_padron.id},
            format='json',
        )
        self.assertEqual(res_p_nopad.status_code, status.HTTP_400_BAD_REQUEST)

        res_post = self.client_admin.post(
            f'/api/v1/events/{evento.id}/postulaciones/',
            {'vacante': vac.id, 'egresado': eg_ok.id},
            format='json',
        )
        self.assertEqual(res_post.status_code, status.HTTP_201_CREATED)
        post = Postulacion.objects.get(pk=res_post.data['postulacion']['id'])
        self.assertEqual(post.evento_id, evento.id)
        self.assertEqual(post.registrada_manual_por_id, self.admin.id)

        # Duplicado postulación -> 400
        res_post_dup = self.client_admin.post(
            f'/api/v1/events/{evento.id}/postulaciones/',
            {'vacante': vac.id, 'egresado': eg_ok.id},
            format='json',
        )
        self.assertEqual(res_post_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Confirmar contratación -> crea Colocacion, actualiza postulación e inactiva egresado
        res_conf = self.client_admin.post(
            f'/api/v1/events/{evento.id}/confirmar-contratado/',
            {'postulacion_id': post.id, 'observaciones': 'Contratado en feria'},
            format='json',
        )
        self.assertEqual(res_conf.status_code, status.HTTP_201_CREATED)

        post.refresh_from_db()
        eg_ok.refresh_from_db()
        self.egresado.refresh_from_db()
        self.assertEqual(post.estado, 'Aceptada')
        self.assertTrue(eg_ok.colocado)
        self.assertFalse(eg_ok.activo_bolsa)
        self.assertEqual(eg_ok.motivo_inactividad, 'colocado')
        self.assertFalse(self.egresado.is_active)
        self.assertTrue(
            Colocacion.objects.filter(egresado=eg_ok, vacante=vac, evento=evento).exists()
        )

        # Confirmar duplicado -> 400
        res_conf_dup = self.client_admin.post(
            f'/api/v1/events/{evento.id}/confirmar-contratado/',
            {'postulacion_id': post.id},
            format='json',
        )
        self.assertEqual(res_conf_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # 6. Resumen y operación devuelven contadores correctos
        res_resumen = self.client_admin.get('/api/v1/events/resumen-operacion/')
        self.assertEqual(res_resumen.status_code, status.HTTP_200_OK)
        self.assertEqual(
            res_resumen.data[str(evento.id)],
            {'empresas': 2, 'vacantes': 1, 'postulaciones': 1, 'colocaciones': 1},
        )

        res_op = self.client_admin.get(f'/api/v1/events/{evento.id}/operacion/')
        self.assertEqual(res_op.status_code, status.HTTP_200_OK)
        self.assertEqual(res_op.data['contadores']['colocaciones'], 1)
        self.assertTrue(res_op.data['postulaciones'][0]['ya_colocado'])

