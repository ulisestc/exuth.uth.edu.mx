import shutil
import tempfile
from django.test import override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken

from core.models import Giro, Sector, AreaEstudio, Carrera, Idioma
from profiles.models import Egresado, Empresa
from vacantes.models import Vacante, Postulacion, Colocacion, RequisitoIdioma

User = get_user_model()

TEMP_MEDIA_ROOT = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class VacantesUnitTestSuite(APITestCase):
    """
    Suite de Pruebas Unitarias completas para la App 'vacantes':
    - CRUD de Vacantes e idiomas requeridos
    - Validaciones personalizadas de sueldo (sueldo_minimo <= sueldo_maximo)
    - Postulaciones con requisito obligatorio de CV y prevención de candidaturas duplicadas
    - Registro de Colocaciones y sincronización automática egresado.colocado = True
    - Control de Acceso por Roles (RBAC)
    """

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        self.area = AreaEstudio.objects.create(nombre="Tecnologías de la Información y Comunicación")
        self.carrera = Carrera.objects.create(nombre="Tecnologías de la Información", abreviatura="TI", area=self.area)
        self.giro = Giro.objects.create(nombre="Servicios")
        self.sector = Sector.objects.create(nombre="Privado")
        self.idioma = Idioma.objects.create(nombre="Inglés")

        # Usuarios
        self.admin = User.objects.create_user(
            email="admin@test.com", password="Pass123!", nombres="Admin", rol="admin_uth", is_active=True
        )
        self.u_empresa = User.objects.create_user(
            email="empresa@test.com", password="Pass123!", nombres="Tech Solutions", rol="empresa", is_active=True
        )
        self.u_egresado = User.objects.create_user(
            email="egresado@test.com", password="Pass123!", nombres="Juan", apellido_paterno="García", apellido_materno="López", rol="egresado", is_active=True
        )

        # Perfiles
        self.empresa = Empresa.objects.create(
            user=self.u_empresa,
            nombre="Tech Solutions SA",
            domicilio="Calle 1",
            correo_contacto="contacto@tech.com",
            actividad_de_la_empresa="Software",
            giro=self.giro,
            sector=self.sector,
            status="aprobada",
            nombre_contacto="Carlos",
            cargo_contacto="RH"
        )
        cv_file = SimpleUploadedFile("cv_juan.pdf", b"%PDF-1.4 contenido cv", content_type="application/pdf")
        self.egresado = Egresado.objects.create(
            user=self.u_egresado,
            matricula="2026001",
            carrera=self.carrera,
            telefono_celular="7711234567",
            cv=cv_file,
            es_verificado_padron=True,
        )

        # Clientes HTTP
        self.client_admin = APIClient()
        self.client_admin.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.admin).access_token}')

        self.client_empresa = APIClient()
        self.client_empresa.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.u_empresa).access_token}')

        self.client_egresado = APIClient()
        self.client_egresado.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(self.u_egresado).access_token}')

    def test_happy_crear_vacante_con_idiomas(self):
        """HAPPY PATH: Empresa crea vacante válida con lista de idiomas requeridos."""
        payload = {
            "titulo": "Desarrollador Backend Python",
            "tipo_contratacion": "tiempo_completo",
            "modalidad": "presencial",
            "num_candidatos": 2,
            "horario_trabajo": "9:00 a 18:00",
            "nivel_estudios": "ING_LIC",
            "edad": "22 a 35 años",
            "genero": "indistinto",
            "estado_civil": "soltero",
            "es_inclusiva": False,
            "experiencia": "1 año",
            "conocimientos": "Python, Django",
            "habilidades": "REST APIs",
            "actitudes": "Proactivo",
            "responsabilidades": "Desarrollo",
            "sueldo_minimo": "10000.00",
            "sueldo_maximo": "15000.00",
            "salario_a_tratar": False,
            "prestaciones": "Ley",
            "incluye_transporte": False,
            "incluye_comedor": False,
            "documentos_requeridos": "CV",
            "persona_contacto": "Carlos Ruiz",
            "area_estudio": self.area.id,
            "idiomas": [
                {"idioma": self.idioma.id, "nivel": "B2", "obligatorio": True}
            ]
        }

        response = self.client_empresa.post('/api/v1/vacantes/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Vacante.objects.count(), 1)
        self.assertEqual(RequisitoIdioma.objects.count(), 1)

    def test_sad_path_sueldo_minimo_mayor_que_maximo(self):
        """SAD PATH: Intentar crear vacante con sueldo_minimo > sueldo_maximo rechaza con 400 Bad Request."""
        payload = {
            "titulo": "Vacante Inválida Sueldos",
            "tipo_contratacion": "tiempo_completo",
            "modalidad": "presencial",
            "num_candidatos": 1,
            "horario_trabajo": "9:00 a 18:00",
            "nivel_estudios": "ING_LIC",
            "experiencia": "1 año",
            "conocimientos": "Python",
            "habilidades": "Django",
            "actitudes": "Proactivo",
            "responsabilidades": "APIs",
            "sueldo_minimo": "20000.00",
            "sueldo_maximo": "10000.00",
            "prestaciones": "Ley",
            "documentos_requeridos": "CV",
            "persona_contacto": "Carlos Ruiz",
            "area_estudio": self.area.id,
            "idiomas": []
        }

        response = self.client_empresa.post('/api/v1/vacantes/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sueldo", str(response.data))

    def test_happy_postulacion_egresado(self):
        """HAPPY PATH: Egresado se postula únicamente con su CV y no existen campos de multidocumentos."""
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Dev QA",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=8000, sueldo_maximo=12000, persona_contacto="Carlos Ruiz"
        )

        response = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {"vacante": vacante.id})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Postulacion.objects.count(), 1)
        self.assertIn('candidato_cv', response.data)
        self.assertNotIn('incluir_documentos', response.data)
        self.assertNotIn('documentos_adjuntos', response.data)
        self.assertNotIn('candidato_lista_documentos', response.data)

    def test_sad_path_empresa_acceso_suspendido_no_puede_crear_vacante(self):
        """SAD/HAPPY PATH: Empresa con acceso suspendido ('rechazada') recibe 403 al crear vacante; al reactivar acceso ('aprobada') recibe 201."""
        payload = {
            "titulo": "Ingeniero QA Automatización",
            "tipo_contratacion": "tiempo_completo",
            "modalidad": "presencial",
            "num_candidatos": 1,
            "horario_trabajo": "9:00 a 18:00",
            "nivel_estudios": "ING_LIC",
            "experiencia": "1 año",
            "conocimientos": "Selenium, Pytest",
            "habilidades": "Pruebas E2E",
            "actitudes": "Detalle",
            "responsabilidades": "Automatización QA",
            "sueldo_minimo": "12000.00",
            "sueldo_maximo": "16000.00",
            "prestaciones": "Prestaciones de ley",
            "documentos_requeridos": "CV",
            "persona_contacto": "Carlos Ruiz",
            "area_estudio": self.area.id,
            "idiomas": [],
        }

        # Admin suspende el acceso de la empresa
        res_susp = self.client_admin.patch(
            f'/api/v1/profiles/empresas/{self.empresa.id}/cambiar_status/',
            {'status': 'rechazada'},
            format='json',
        )
        self.assertEqual(res_susp.status_code, status.HTTP_200_OK)

        # Empresa suspendida intenta publicar vacante -> 403 Forbidden
        res_forb = self.client_empresa.post('/api/v1/vacantes/', payload, format='json')
        self.assertEqual(res_forb.status_code, status.HTTP_403_FORBIDDEN)

        # Admin reactiva el acceso de la empresa -> 200 OK y ahora puede publicar (201)
        res_react = self.client_admin.patch(
            f'/api/v1/profiles/empresas/{self.empresa.id}/cambiar_status/',
            {'status': 'aprobada'},
            format='json',
        )
        self.assertEqual(res_react.status_code, status.HTTP_200_OK)
        res_ok = self.client_empresa.post('/api/v1/vacantes/', payload, format='json')
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)

    def test_sad_path_postulacion_duplicada(self):
        """SAD PATH: Egresado intenta postularse 2 veces a la misma vacante -> 400 Bad Request."""
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Dev Mobile",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=8000, sueldo_maximo=12000, persona_contacto="Carlos Ruiz"
        )
        Postulacion.objects.create(vacante=vacante, egresado=self.egresado)

        response = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {"vacante": vacante.id})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_sad_path_postulacion_sin_cv(self):
        """SAD PATH: Egresado sin CV cargado intenta postularse -> 400 Bad Request."""
        self.egresado.cv = None
        self.egresado.save()
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Dev Sin CV",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=8000, sueldo_maximo=12000, persona_contacto="Carlos Ruiz"
        )
        response = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {"vacante": vacante.id})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_happy_colocacion_autosincroniza_egresado_colocado(self):
        """HAPPY PATH: Registrar una colocación cambia automáticamente egresado.colocado a True."""
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Dev React",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=8000, sueldo_maximo=12000, persona_contacto="Carlos Ruiz"
        )
        self.assertFalse(self.egresado.colocado)

        payload = {"egresado": self.egresado.id, "vacante": vacante.id}
        response = self.client_admin.post('/api/v1/vacantes/colocaciones/', payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        self.egresado.refresh_from_db()
        self.assertTrue(self.egresado.colocado)

    def test_sad_path_rbac_empresa_no_puede_postularse(self):
        """SAD PATH / RBAC: Una Empresa intenta crear una postulación -> 403 Forbidden."""
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Dev Cloud",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=8000, sueldo_maximo=12000, persona_contacto="Carlos Ruiz"
        )

        response = self.client_empresa.post('/api/v1/vacantes/postulaciones/', {"vacante": vacante.id})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_opcion_b_flujo_completo_filtro_uth(self):
        """
        OPCIÓN B - FLUJO CON FILTRO UTH:
        1. Egresado se postula -> Estado inicial: 'revision_uth'.
        2. Empresa NO ve la postulación mientras esté en 'revision_uth'.
        3. Admin UTH aprueba la postulación -> Estado cambia a 'enviada_empresa'.
        4. Empresa ya puede ver la postulación.
        5. Empresa evalúa y marca 'Aceptada' -> Genera Colocación y egresado.colocado=True.
        """
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Ingeniero DevOps",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=12000, sueldo_maximo=18000, persona_contacto="Carlos Ruiz"
        )

        # 1. Egresado se postula
        res_post = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {"vacante": vacante.id})
        self.assertEqual(res_post.status_code, status.HTTP_201_CREATED)
        post_id = res_post.data['id']
        self.assertEqual(res_post.data['estado'], 'revision_uth')

        # 2. Empresa NO debe verla aún en su listado
        res_empresa_list = self.client_empresa.get('/api/v1/vacantes/postulaciones/')
        self.assertEqual(res_empresa_list.status_code, status.HTTP_200_OK)
        ids_visibles_empresa = [p['id'] for p in res_empresa_list.data.get('results', res_empresa_list.data)]
        self.assertNotIn(post_id, ids_visibles_empresa)

        # 3. Admin UTH revisa y aprueba (Enviar a Empresa)
        res_aprobar = self.client_admin.post(f'/api/v1/vacantes/postulaciones/{post_id}/aprobar-uth/')
        self.assertEqual(res_aprobar.status_code, status.HTTP_200_OK)
        self.assertEqual(res_aprobar.data['estado'], 'enviada_empresa')

        # 4. Empresa ahora SÍ puede verla
        res_empresa_list2 = self.client_empresa.get('/api/v1/vacantes/postulaciones/')
        ids_visibles_empresa2 = [p['id'] for p in res_empresa_list2.data.get('results', res_empresa_list2.data)]
        self.assertIn(post_id, ids_visibles_empresa2)

        # 5. Empresa evalúa y acepta al egresado
        res_aceptar = self.client_empresa.patch(f'/api/v1/vacantes/postulaciones/{post_id}/', {'estado': 'Aceptada'})
        self.assertEqual(res_aceptar.status_code, status.HTTP_200_OK)
        self.assertEqual(res_aceptar.data['estado'], 'Aceptada')

        # Verifica sincronización automática de Colocación
        self.egresado.refresh_from_db()
        self.assertTrue(self.egresado.colocado)
        self.assertTrue(Colocacion.objects.filter(egresado=self.egresado, vacante=vacante).exists())

    def test_opcion_b_uth_rechaza_postulacion_detenida(self):
        """OPCIÓN B: UTH rechaza postulación en filtro -> Estado 'rechazada_uth', nunca llega a la empresa."""
        vacante = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Data Scientist",
            tipo_contratacion="tiempo_completo", modalidad="presencial",
            sueldo_minimo=15000, sueldo_maximo=25000, persona_contacto="Carlos Ruiz"
        )
        post = Postulacion.objects.create(vacante=vacante, egresado=self.egresado, estado='revision_uth')

        # Admin UTH rechaza por no cumplir perfil
        res_rechazar = self.client_admin.post(
            f'/api/v1/vacantes/postulaciones/{post.id}/rechazar-uth/',
            {'notas_uth': 'No cubre perfil de experiencia'}
        )
        self.assertEqual(res_rechazar.status_code, status.HTTP_200_OK)
        self.assertEqual(res_rechazar.data['estado'], 'rechazada_uth')

        # Empresa nunca la ve
        res_emp = self.client_empresa.get('/api/v1/vacantes/postulaciones/')
        ids_visibles = [p['id'] for p in res_emp.data.get('results', res_emp.data)]
        self.assertNotIn(post.id, ids_visibles)

    def test_privacidad_datos_empresa_en_vacante_por_rol(self):
        """PRIVACIDAD #10: GET /api/v1/vacantes/{id}/ oculta contacto y domicilio exacto a anónimos y egresados."""
        self.empresa.ciudad = "Huejotzingo"
        self.empresa.estado = "Puebla"
        self.empresa.telefono_oficina = "2222210642"
        self.empresa.telefono_celular = "2221113344"
        self.empresa.save()

        vacante = Vacante.objects.create(
            empresa=self.empresa,
            area_estudio=self.area,
            titulo="Ingeniero de Procesos",
            status="aprobada",
            tipo_contratacion="tiempo_completo",
            modalidad="presencial",
            sueldo_minimo=18000,
            sueldo_maximo=20000,
            persona_contacto="Lic. Rebeca Cortés",
            entrevistador="Lic. Rebeca Cortés",
        )

        client_anon = APIClient()
        campos_privados = [
            'empresa_domicilio', 'empresa_correo', 'empresa_telefono', 'empresa_celular',
            'empresa_contacto_nombre', 'empresa_contacto_cargo', 'persona_contacto', 'entrevistador',
        ]

        # Visitante anonimo no puede consultar vacantes (Req. #20)
        self.assertEqual(
            client_anon.get('/api/v1/vacantes/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            client_anon.get(f'/api/v1/vacantes/{vacante.id}/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Egresado autenticado solo recibe ciudad, estado, nombre y giro (Req. #10)
        res = self.client_egresado.get(f'/api/v1/vacantes/{vacante.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['empresa_nombre'], self.empresa.nombre)
        self.assertEqual(res.data['empresa_ciudad'], 'Huejotzingo')
        self.assertEqual(res.data['empresa_estado'], 'Puebla')
        self.assertEqual(res.data['empresa_giro'], self.giro.nombre)
        for campo in campos_privados:
            self.assertNotIn(campo, res.data)

        # Admin UTH y la empresa propietaria mantienen acceso total
        for cliente in (self.client_admin, self.client_empresa):
            res = cliente.get(f'/api/v1/vacantes/{vacante.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data['empresa_ciudad'], 'Huejotzingo')
            self.assertEqual(res.data['empresa_estado'], 'Puebla')
            for campo in campos_privados:
                self.assertIn(campo, res.data)

    def test_inactivacion_y_bloqueo_login_con_felicitacion_al_ser_aceptado(self):
        """TARJETA #15: Al aceptar postulación se bloquea el login (is_active=False) y al intentar entrar devuelve 403 con felicitación y contacto Admin."""
        vac1 = Vacante.objects.create(
            empresa=self.empresa,
            area_estudio=self.area,
            titulo="Ingeniero de Datos",
            status="aprobada",
            tipo_contratacion="tiempo_completo",
            modalidad="presencial",
            sueldo_minimo=18000,
            sueldo_maximo=22000,
            persona_contacto="Ing. Carlos",
        )
        vac2 = Vacante.objects.create(
            empresa=self.empresa,
            area_estudio=self.area,
            titulo="Ingeniero DevOps",
            status="aprobada",
            tipo_contratacion="tiempo_completo",
            modalidad="presencial",
            sueldo_minimo=20000,
            sueldo_maximo=25000,
            persona_contacto="Ing. Carlos",
        )

        res_post = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {'vacante': vac1.id}, format='json')
        self.assertEqual(res_post.status_code, status.HTTP_201_CREATED)
        post_id = res_post.data['id']

        res_turnar = self.client_admin.post(f'/api/v1/vacantes/postulaciones/{post_id}/aprobar-uth/', {}, format='json')
        self.assertEqual(res_turnar.status_code, status.HTTP_200_OK)

        res_aceptar = self.client_empresa.patch(
            f'/api/v1/vacantes/postulaciones/{post_id}/', {'estado': 'Aceptada'}, format='json'
        )
        self.assertEqual(res_aceptar.status_code, status.HTTP_200_OK)

        self.egresado.refresh_from_db()
        self.u_egresado.refresh_from_db()
        self.assertTrue(self.egresado.colocado)
        self.assertFalse(self.egresado.activo_bolsa)
        self.assertEqual(self.egresado.motivo_inactividad, 'colocado')
        self.assertFalse(self.u_egresado.is_active)
        self.assertIsNotNone(self.u_egresado.deactivated_at)

        # Contraseña incorrecta NO revela motivo de inactividad (401 estándar)
        res_bad_pw = APIClient().post('/api/v1/auth/jwt/create/', {
            'email': 'egresado@test.com',
            'password': 'WrongPassword99!',
        })
        self.assertEqual(res_bad_pw.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotIn('motivo_inactividad', res_bad_pw.data)

        # Contraseña correcta bloquea login (403) pero entrega felicitación y aviso de contactar a Admin UTH
        res_login = APIClient().post('/api/v1/auth/jwt/create/', {
            'email': 'egresado@test.com',
            'password': 'Pass123!',
        })
        self.assertEqual(res_login.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res_login.data['motivo_inactividad'], 'colocado')
        self.assertIn('Felicitaciones', res_login.data['titulo'])
        self.assertIn('bolsadetrabajo@uth.edu.mx', res_login.data['detail'])

        # Un token previo tampoco puede ya consultar perfil ni postularse (401 por is_active=False)
        res_me = self.client_egresado.get('/api/v1/profiles/egresados/me/')
        self.assertEqual(res_me.status_code, status.HTTP_401_UNAUTHORIZED)

        res_bloqueado = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {'vacante': vac2.id}, format='json')
        self.assertEqual(res_bloqueado.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_folio_fol_consecutivo_idempotente_y_colision_simulada(self):
        """D3: asignar_folio_fol asigna consecutivos, es idempotente y reintenta ante colisión UNIQUE."""
        from unittest.mock import patch

        vac1 = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Vacante FOL 1", status="pendiente",
            tipo_contratacion="tiempo_completo", modalidad="presencial", persona_contacto="RH"
        )
        vac2 = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Vacante FOL 2", status="pendiente",
            tipo_contratacion="tiempo_completo", modalidad="presencial", persona_contacto="RH"
        )
        vac3 = Vacante.objects.create(
            empresa=self.empresa, area_estudio=self.area, titulo="Vacante FOL 3", status="pendiente",
            tipo_contratacion="tiempo_completo", modalidad="presencial", persona_contacto="RH"
        )

        # Al crear no se asigna F.O.L.
        self.assertIsNone(vac1.folio_fol)

        # Secuencia consecutiva + idempotencia
        self.assertEqual(vac1.asignar_folio_fol(), 1)
        self.assertEqual(vac1.asignar_folio_fol(), 1)
        self.assertEqual(vac2.asignar_folio_fol(), 2)

        # Simular colisión concurrente: primer aggregate devuelve max_folio=1 (choca con folio=2 de vac2)
        aggregate_original = Vacante.objects.aggregate
        llamadas = {'n': 0}

        def aggregate_con_colision(*args, **kwargs):
            llamadas['n'] += 1
            if llamadas['n'] == 1:
                return {'max_folio': 1}
            return aggregate_original(*args, **kwargs)

        with patch.object(Vacante.objects, 'aggregate', side_effect=aggregate_con_colision):
            folio_vac3 = vac3.asignar_folio_fol()

        self.assertEqual(llamadas['n'], 2)
        self.assertEqual(folio_vac3, 3)
        vac3.refresh_from_db()
        self.assertEqual(vac3.folio_fol, 3)

    def test_campos_internos_read_only_y_ocultos_en_vacante_y_postulacion(self):
        """Paso 0.5: folio_fol, origen, evento y registrada_manual_por son read_only; folio_fol y registrada_manual_por solo visibles para admin_uth/soporte_ti."""
        from datetime import timedelta
        from django.utils import timezone
        from events.models import Evento

        u_soporte = User.objects.create_user(
            email="soporte_fol@uth.edu.mx", password="Pass123!", nombres="Soporte", rol="soporte_ti", is_active=True
        )
        client_soporte = APIClient()
        client_soporte.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(u_soporte).access_token}')

        inicio = timezone.now() + timedelta(days=5)
        evento = Evento.objects.create(
            nombre="Feria Test", tipo_evento="feria_empleo",
            fecha_inicio=inicio, fecha_fin=inicio + timedelta(hours=3),
            lugar="UTH", descripcion="Evento prueba", is_active=True,
        )

        # Empresa intenta inyectar folio_fol, origen y evento al crear vacante -> ignorados por read_only
        res_crear = self.client_empresa.post('/api/v1/vacantes/', {
            'titulo': 'Analista QA',
            'area_estudio': self.area.id,
            'tipo_contratacion': 'tiempo_completo',
            'modalidad': 'presencial',
            'num_candidatos': 1,
            'horario_trabajo': 'L-V 9 a 18',
            'experiencia': '1 año',
            'conocimientos': 'Testing',
            'habilidades': 'Detalle',
            'actitudes': 'Proactivo',
            'responsabilidades': 'Pruebas',
            'prestaciones': 'De ley',
            'documentos_requeridos': 'CV',
            'persona_contacto': 'RH',
            'folio_fol': 9999,
            'origen': 'evento',
            'evento': evento.id,
        }, format='json')
        self.assertEqual(res_crear.status_code, status.HTTP_201_CREATED)
        vac = Vacante.objects.get(pk=res_crear.data['id'])
        self.assertIsNone(vac.folio_fol)
        self.assertEqual(vac.origen, 'bolsa_linea')
        self.assertIsNone(vac.evento_id)

        vac.status = 'aprobada'
        vac.save(update_fields=['status'])
        vac.asignar_folio_fol()

        # folio_fol visible solo para admin_uth y soporte_ti; oculto para egresado y empresa propietaria
        for cliente_admin in (self.client_admin, client_soporte):
            res = cliente_admin.get(f'/api/v1/vacantes/{vac.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data['folio_fol'], vac.folio_fol)

        for cliente_no_admin in (self.client_egresado, self.client_empresa):
            res = cliente_no_admin.get(f'/api/v1/vacantes/{vac.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertNotIn('folio_fol', res.data)

        # Egresado intenta inyectar evento y registrada_manual_por al postularse -> ignorados por read_only
        res_post = self.client_egresado.post('/api/v1/vacantes/postulaciones/', {
            'vacante': vac.id,
            'evento': evento.id,
            'registrada_manual_por': self.admin.id,
        }, format='json')
        self.assertEqual(res_post.status_code, status.HTTP_201_CREATED)
        post = Postulacion.objects.get(pk=res_post.data['id'])
        self.assertIsNone(post.evento_id)
        self.assertIsNone(post.registrada_manual_por_id)

        # Asignamos registrada_manual_por en BD y aprobamos a empresa para que la empresa también la vea
        post.registrada_manual_por = self.admin
        post.estado = 'enviada_empresa'
        post.save(update_fields=['registrada_manual_por', 'estado'])

        for cliente_admin in (self.client_admin, client_soporte):
            res = cliente_admin.get(f'/api/v1/vacantes/postulaciones/{post.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data['registrada_manual_por'], self.admin.id)

        for cliente_no_admin in (self.client_egresado, self.client_empresa):
            res = cliente_no_admin.get(f'/api/v1/vacantes/postulaciones/{post.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertNotIn('registrada_manual_por', res.data)

    def test_aprobar_vacante_asigna_folio_fol_automaticamente(self):
        """#12 / D3: Al aprobar vacante vía cambiar_status se asigna folio_fol consecutivo automáticamente."""
        vac = Vacante.objects.create(
            empresa=self.empresa,
            area_estudio=self.area,
            titulo="Ingeniero de Calidad",
            status="pendiente",
            tipo_contratacion="tiempo_completo",
            modalidad="presencial",
            persona_contacto="RH",
        )
        self.assertIsNone(vac.folio_fol)

        res = self.client_admin.patch(
            f'/api/v1/vacantes/{vac.id}/cambiar_status/',
            {'status': 'aprobada'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        vac.refresh_from_db()
        self.assertEqual(vac.status, 'aprobada')
        self.assertIsNotNone(vac.folio_fol)
        self.assertGreaterEqual(vac.folio_fol, 1)

    def test_formato_pdf_vacante_permisos_1_pagina_candidatos_y_sin_typo(self):
        """#12: GET /vacantes/{id}/formato-pdf/ solo admin_uth/soporte_ti, 1 hoja carta, folios validados y sin typo."""
        import re
        import zlib
        from core.models import Idioma
        from vacantes.models import RequisitoIdioma

        u_soporte = User.objects.create_user(
            email="soporte_pdf@uth.edu.mx", password="Pass123!", nombres="Soporte", rol="soporte_ti", is_active=True
        )
        client_soporte = APIClient()
        client_soporte.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(u_soporte).access_token}')

        client_anon = APIClient()

        texto_largo = "Experiencia y funciones detalladas " * 25
        vac = Vacante.objects.create(
            empresa=self.empresa,
            area_estudio=self.area,
            titulo="Ingeniero de Procesos Industriales",
            status="aprobada",
            tipo_contratacion="tiempo_completo",
            modalidad="presencial",
            num_candidatos=2,
            horario_trabajo="Lunes a Viernes 8:00 a 17:30",
            edad="25 años en adelante",
            genero="indistinto",
            estado_civil="indistinto",
            experiencia=texto_largo,
            conocimientos=texto_largo,
            habilidades=texto_largo,
            responsabilidades=texto_largo,
            sueldo_minimo=18000,
            sueldo_maximo=22000,
            prestaciones="Prestaciones de ley y vales",
            incluye_transporte=True,
            incluye_comedor=True,
            persona_contacto="Contacto RH",
            entrevistador="Lic. Rebeca Cortés",
            observaciones=texto_largo,
        )
        idioma, _ = Idioma.objects.get_or_create(nombre="Inglés")
        RequisitoIdioma.objects.create(vacante=vac, idioma=idioma, nivel="B1", obligatorio=True)

        # Crear 17 egresados validados + 1 en revision_uth + 1 rechazada_uth
        folios_validados = []
        for idx in range(1, 18):
            folio = 5100 + idx
            u = User.objects.create_user(
                email=f"egr_pdf_{idx}@uth.edu.mx",
                password="Pass123!",
                nombres=f"Cand{idx}",
                rol="egresado",
                is_active=True,
            )
            eg = Egresado.objects.create(
                user=u,
                matricula=f"352211{idx:04d}",
                curp=f"CURP000000HDFR{idx:04d}"[:18],
                carrera=self.carrera,
                folio_bolsa=folio,
                es_verificado_padron=True,
            )
            estado = 'enviada_empresa' if idx <= 15 else ('Aceptada' if idx == 16 else 'Rechazada')
            Postulacion.objects.create(vacante=vac, egresado=eg, estado=estado)
            folios_validados.append(str(folio))

        # No validados: no deben aparecer en la cuadrícula
        u_rev = User.objects.create_user(email="egr_rev_pdf@uth.edu.mx", password="Pass123!", rol="egresado", is_active=True)
        eg_rev = Egresado.objects.create(
            user=u_rev, matricula="3522990001", curp="CURPREV00000000001", carrera=self.carrera, folio_bolsa=9876
        )
        Postulacion.objects.create(vacante=vac, egresado=eg_rev, estado='revision_uth')

        u_rech = User.objects.create_user(email="egr_rech_pdf@uth.edu.mx", password="Pass123!", rol="egresado", is_active=True)
        eg_rech = Egresado.objects.create(
            user=u_rech, matricula="3522990002", curp="CURPRECH0000000002", carrera=self.carrera, folio_bolsa=9877
        )
        Postulacion.objects.create(vacante=vac, egresado=eg_rech, estado='rechazada_uth')

        url = f'/api/v1/vacantes/{vac.id}/formato-pdf/'

        # Permisos: anónimo 401, egresado 403, empresa 403
        self.assertEqual(client_anon.get(url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client_egresado.get(url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client_empresa.get(url).status_code, status.HTTP_403_FORBIDDEN)

        # Admin UTH y Soporte TI -> 200 PDF
        res_soporte = client_soporte.get(url)
        self.assertEqual(res_soporte.status_code, status.HTTP_200_OK)

        res = self.client_admin.get(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res['Content-Type'], 'application/pdf')
        self.assertIn(f'Formato_Vacante_{vac.clave_vacante}.pdf', res['Content-Disposition'])

        pdf_bytes = res.content
        self.assertTrue(pdf_bytes.startswith(b'%PDF-'))

        # Estrictamente 1 página
        paginas = re.findall(rb'/Type\s*/Page(?!s)\b', pdf_bytes)
        self.assertEqual(len(paginas), 1)

        # Extraer texto descomprimiendo streams ASCII85 + Flate de ReportLab
        import base64
        partes_texto = [pdf_bytes]
        for raw_stream in re.findall(rb'stream\r?\n(.*?)endstream', pdf_bytes, re.S):
            limpio = raw_stream.strip()
            try:
                con_cabecera = limpio if limpio.startswith(b'<~') else (b'<~' + limpio)
                dec = base64.a85decode(con_cabecera, adobe=True)
                partes_texto.append(zlib.decompress(dec))
            except Exception:
                try:
                    partes_texto.append(zlib.decompress(raw_stream))
                except Exception:
                    pass
        texto_pdf = b'\n'.join(partes_texto).decode('latin-1', errors='ignore')

        self.assertIn('Transporte:', texto_pdf)
        self.assertNotIn('Transpoorte', texto_pdf)
        self.assertIn('UTH-VN-DDE-F-DSBT/02', texto_pdf)
        self.assertIn('REVISI', texto_pdf)
        self.assertIn(vac.clave_vacante, texto_pdf)

        # Primeros 15 folios validados incluidos; los no validados excluidos
        for folio in folios_validados[:15]:
            self.assertIn(folio, texto_pdf)
        self.assertNotIn('9876', texto_pdf)
        self.assertNotIn('9877', texto_pdf)
        self.assertIn('+ 2 adicionales', texto_pdf)


