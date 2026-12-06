import shutil
import tempfile
from django.test import override_settings
from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken

from profiles.models import Egresado, Empresa
from core.models import AreaEstudio, Carrera, Giro, Sector

User = get_user_model()

TEMP_MEDIA_ROOT = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class ProfilesE2ETests(APITestCase):
    """
    Suite de Pruebas Unitarias completas para la App 'profiles':
    - Creación y edición de perfiles Egresado y Empresa con campos actualizados.
    - Carga, consulta y eliminación de archivo único de CV en PDF ('egresados/cvs') y ausencia de multidocumentos.
    - Filtros anti-fantasmas, control activo/inactivo de 6 meses y Soft Delete.
    - Seguridad de autorización horizontal (IsOwnerOrReadOnly / RBAC).
    """

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        self.area = AreaEstudio.objects.create(nombre="Ingeniería y Ciencias Exactas")
        self.carrera = Carrera.objects.create(nombre="Ingeniería de Software", abreviatura="IS", area=self.area)
        self.giro = Giro.objects.create(nombre="Tecnología")
        self.sector = Sector.objects.create(nombre="TI Privado")

        # Crear usuarios con is_active=True
        self.user_egresado_1 = User.objects.create_user(
            email="egresado1@test.com", password="password123", rol="egresado",
            nombres="Egresado", apellido_paterno="Uno", apellido_materno="Test", is_active=True
        )
        self.user_egresado_2 = User.objects.create_user(
            email="egresado2@test.com", password="password123", rol="egresado",
            nombres="Egresado", apellido_paterno="Dos", apellido_materno="Test", is_active=True
        )
        self.user_empresa = User.objects.create_user(
            email="empresa@test.com", password="password123", rol="empresa",
            nombres="Empresa", apellido_paterno="Uno", apellido_materno="Test", is_active=True
        )

        # Clientes HTTP autenticados
        self.client_e1 = APIClient()
        token_e1 = RefreshToken.for_user(self.user_egresado_1).access_token
        self.client_e1.credentials(HTTP_AUTHORIZATION=f'JWT {token_e1}')

        self.client_e2 = APIClient()
        token_e2 = RefreshToken.for_user(self.user_egresado_2).access_token
        self.client_e2.credentials(HTTP_AUTHORIZATION=f'JWT {token_e2}')

        self.client_emp = APIClient()
        token_emp = RefreshToken.for_user(self.user_empresa).access_token
        self.client_emp.credentials(HTTP_AUTHORIZATION=f'JWT {token_emp}')

        self.client_anon = APIClient()

    def test_crear_perfil_egresado_con_cv_unico_y_sin_multidocumentos(self):
        """HAPPY/SAD PATH: Subida multipart de CV único, descarga/eliminación en /me/cv/ y 404 en antiguos endpoints de multidocumentos."""
        cv_falso = SimpleUploadedFile("curriculum.pdf", b"%PDF-1.4 archivo_binario_cv", content_type="application/pdf")

        payload = {
            "user": self.user_egresado_1.id,
            "matricula": "202012345",
            "curp": "TEST12345678901234",
            "telefono_celular": "7711234567",
            "domicilio": "Calle Principal 123",
            "genero": "M",
            "carrera": self.carrera.id,
            "nivel_estudios": "ING_LIC",
            "habilidades": "Django, Git, REST APIs",
            "cv": cv_falso
        }

        response = self.client_e1.post('/api/v1/profiles/egresados/', payload, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Egresado.objects.count(), 1)
        self.assertNotIn('documentos_precargados', response.data)

        egresado = Egresado.objects.first()
        self.assertIn("egresados/cvs", egresado.cv.name)

        # Consultar /me/cv/ (descarga en línea) -> 200 PDF
        res_me_cv = self.client_e1.get('/api/v1/profiles/egresados/me/cv/')
        self.assertEqual(res_me_cv.status_code, status.HTTP_200_OK)
        self.assertEqual(res_me_cv['Content-Type'], 'application/pdf')

        # Endpoints antiguos de multidocumentos ya no existen -> 404
        res_me_docs = self.client_e1.get('/api/v1/profiles/egresados/me/documentos/')
        self.assertEqual(res_me_docs.status_code, status.HTTP_404_NOT_FOUND)
        res_id_docs = self.client_e1.get(f'/api/v1/profiles/egresados/{egresado.id}/documentos/')
        self.assertEqual(res_id_docs.status_code, status.HTTP_404_NOT_FOUND)

        # Eliminar CV en /me/cv/ -> 200 y posterior consulta devuelve 404
        res_del_cv = self.client_e1.delete('/api/v1/profiles/egresados/me/cv/')
        self.assertEqual(res_del_cv.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client_e1.get('/api/v1/profiles/egresados/me/cv/').status_code, status.HTTP_404_NOT_FOUND)

    def test_rbac_rol_invalido_y_duplicado_en_creacion_perfiles(self):
        """SAD PATH / RBAC: Rol cruzado recibe 403 y crear segundo perfil OneToOne recibe 400."""
        # Empresa intenta crear perfil de Egresado -> 403
        res_rol_eg = self.client_emp.post('/api/v1/profiles/egresados/', {"matricula": "X1"})
        self.assertEqual(res_rol_eg.status_code, status.HTTP_403_FORBIDDEN)

        # Egresado intenta crear perfil de Empresa -> 403
        res_rol_emp = self.client_e1.post('/api/v1/profiles/empresas/', {"nombre": "Fake SA"})
        self.assertEqual(res_rol_emp.status_code, status.HTTP_403_FORBIDDEN)

        # Crear perfil válido de Egresado y luego intentar duplicar OneToOne -> 400
        base_eg = {
            "matricula": "2026111",
            "curp": "DUPL11111111111111",
            "telefono_celular": "2221112233",
            "domicilio": "Calle 1",
            "genero": "M",
            "carrera": self.carrera.id,
            "nivel_estudios": "ING_LIC",
            "habilidades": "Python",
        }
        self.assertEqual(self.client_e1.post('/api/v1/profiles/egresados/', base_eg).status_code, status.HTTP_201_CREATED)
        dup_eg = {**base_eg, "matricula": "2026222", "curp": "DUPL22222222222222"}
        self.assertEqual(self.client_e1.post('/api/v1/profiles/egresados/', dup_eg).status_code, status.HTTP_400_BAD_REQUEST)

    def test_crear_perfil_empresa(self):
        """HAPPY PATH: Creación de perfil de Empresa con campos requeridos actualizados."""
        payload = {
            "user": self.user_empresa.id,
            "nombre": "Tech Corp SA de CV",
            "domicilio": "Calle Falsa 123",
            "telefono_oficina": "7719876543",
            "telefono_celular": "7711112222",
            "correo_contacto": "contacto@techcorp.com",
            "actividad_de_la_empresa": "Desarrollo de software",
            "campo": "Servicios TI",
            "giro": self.giro.id,
            "sector": self.sector.id,
            "nombre_contacto": "Ing. García",
            "cargo_contacto": "Gerente RH"
        }

        response = self.client_emp.post('/api/v1/profiles/empresas/', payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Empresa.objects.count(), 1)
        # Ahora las empresas nacen aprobadas directamente para poder usar la plataforma
        self.assertEqual(Empresa.objects.first().status, 'aprobada')

    def test_seguridad_is_authenticated(self):
        """SAD PATH: Petición anónima sin token JWT es rechazada con 401 Unauthorized."""
        response = self.client_anon.get('/api/v1/profiles/egresados/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_seguridad_is_owner_or_read_only(self):
        """SAD PATH / RBAC: Egresado 2 intenta modificar el perfil de Egresado 1 -> 403 Forbidden."""
        perfil_e1 = Egresado.objects.create(
            user=self.user_egresado_1,
            matricula="111",
            curp="TEST11111111111111",
            telefono_celular="7711111111",
            domicilio="Calle 1",
            genero="M",
            carrera=self.carrera,
            habilidades="Python"
        )

        # Lectura por egresado 2 -> OK
        res_get = self.client_e2.get(f'/api/v1/profiles/egresados/{perfil_e1.id}/')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)

        # Intento de edición por egresado 2 -> 403 FORBIDDEN
        res_patch = self.client_e2.patch(f'/api/v1/profiles/egresados/{perfil_e1.id}/', {"telefono_celular": "9999999999"})
        self.assertEqual(res_patch.status_code, status.HTTP_403_FORBIDDEN)

    def test_soft_delete_y_filtro_antifantasmas(self):
        """HAPPY PATH: Soft delete de perfil desactiva el usuario y oculta del get_queryset."""
        perfil_e1 = Egresado.objects.create(
            user=self.user_egresado_1,
            matricula="111",
            curp="TEST11111111111111",
            telefono_celular="7711111111",
            domicilio="Calle 1",
            genero="M",
            carrera=self.carrera,
            habilidades="Python"
        )

        res_delete = self.client_e1.delete(f'/api/v1/profiles/egresados/{perfil_e1.id}/')
        self.assertEqual(res_delete.status_code, status.HTTP_204_NO_CONTENT)

        # Registro físico sigue en BD
        self.assertEqual(Egresado.objects.count(), 1)

        # Marca de desactivación en el User
        self.user_egresado_1.refresh_from_db()
        self.assertIsNotNone(self.user_egresado_1.deactivated_at)

    def test_importar_padron_excel_y_validacion_egresado(self):
        """HAPPY PATH: Carga masiva de Padrón en Excel y validación automática al registrarse."""
        import openpyxl
        from io import BytesIO
        from profiles.models import PadronEgresado

        user_admin = User.objects.create_user(
            email="admin_padron@uth.edu.mx", password="password123", rol="admin_uth", is_active=True
        )
        client_admin = APIClient()
        client_admin.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(user_admin).access_token}')

        # Crear archivo Excel en memoria simulando las columnas de Servicios Escolares
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Hoja3"
        ws.append(["Matricula", "Carrera", "Nombre", "Nivel", "Género", "CURP", "Correo Electrónico"])
        ws.append(["3521110550", "Diseño Textil y Moda", "Lizeth Bello Coyotecatl", "Ing", "F", "BECL990101MPLP01", "coyolizeth3@gmail.com"])
        ws.append(["3521110181", "Diseño Textil y Moda", "Lizeht Monserrat Pérez", "Ing", "F", "PESM990202MPLP02", "lizs88621@gmail.com"])

        buffer = BytesIO()
        wb.save(buffer)
        buffer.seek(0)
        archivo_excel = SimpleUploadedFile("padron_test.xlsx", buffer.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

        res_import = client_admin.post('/api/v1/profiles/padron/importar/', {'archivo': archivo_excel}, format='multipart')
        self.assertEqual(res_import.status_code, status.HTTP_200_OK)
        self.assertEqual(res_import.data['creados'], 2)
        self.assertEqual(PadronEgresado.objects.count(), 2)

        # Ahora registrar un egresado cuya matrícula ESTÁ en el padrón -> es_verificado_padron = True
        payload_verificado = {
            "matricula": "3521110550",
            "curp": "BECL990101MPLP01XX",
            "telefono_celular": "2225801416",
            "domicilio": "Calle Puebla 10",
            "genero": "F",
            "carrera": self.carrera.id,
            "nivel_estudios": "ING_LIC",
            "habilidades": "Diseño"
        }

        res_e1 = self.client_e1.post('/api/v1/profiles/egresados/', payload_verificado)
        self.assertEqual(res_e1.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res_e1.data['es_verificado_padron'])

        # Registrar un egresado cuya matrícula NO está en el padrón -> es_verificado_padron = False (para revisión manual)
        payload_no_verificado = {
            "matricula": "9999999999",
            "curp": "TEST99999999999999",
            "telefono_celular": "7719999999",
            "domicilio": "Calle Desconocida",
            "genero": "M",
            "carrera": self.carrera.id,
            "nivel_estudios": "TSU",
            "habilidades": "Electricidad"
        }
        res_e2 = self.client_e2.post('/api/v1/profiles/egresados/', payload_no_verificado)
        self.assertEqual(res_e2.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res_e2.data['es_verificado_padron'])

        # El egresado NO verificado en padrón NO debe poder iniciar sesión hasta ser validado por UTH
        client_anon = APIClient()
        res_login_bloqueado = client_anon.post('/api/v1/auth/jwt/create/', {
            'email': self.user_egresado_2.email,
            'password': 'password123',
        })
        self.assertEqual(res_login_bloqueado.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res_login_bloqueado.data.get('motivo_inactividad'), 'pendiente_padron')

        # Al validarlo manualmente el Admin UTH, ya puede iniciar sesión
        res_validar = client_admin.patch(
            f"/api/v1/profiles/egresados/{res_e2.data['id']}/verificar-padron/",
            {'es_verificado_padron': True},
            format='json',
        )
        self.assertEqual(res_validar.status_code, status.HTTP_200_OK)
        self.assertTrue(res_validar.data['es_verificado_padron'])

        res_login_ok = client_anon.post('/api/v1/auth/jwt/create/', {
            'email': self.user_egresado_2.email,
            'password': 'password123',
        })
        self.assertEqual(res_login_ok.status_code, status.HTTP_200_OK)
        self.assertIn('access', res_login_ok.data)

    def test_descarga_segura_cv_para_angular(self):
        """HAPPY PATH: Endpoint /api/v1/profiles/egresados/{id}/cv/ entrega el PDF con Content-Disposition."""
        cv_falso = SimpleUploadedFile("mi_curriculum.pdf", b"%PDF-1.4 contenido binario", content_type="application/pdf")
        egresado = Egresado.objects.create(
            user=self.user_egresado_1,
            matricula="333",
            curp="TEST33333333333333",
            telefono_celular="7713333333",
            domicilio="Calle 3",
            genero="M",
            carrera=self.carrera,
            habilidades="Python, Angular",
            cv=cv_falso
        )

        res_cv = self.client_e1.get(f'/api/v1/profiles/egresados/{egresado.id}/cv/')
        self.assertEqual(res_cv.status_code, status.HTTP_200_OK)
        self.assertEqual(res_cv['Content-Type'], 'application/pdf')
        self.assertIn('inline', res_cv['Content-Disposition'])

    def test_privacidad_datos_empresariales_por_rol(self):
        """PRIVACIDAD #10: Anónimo y egresado solo ven nombre, ciudad, estado y giro; admin y empresa dueña ven todo."""
        empresa = Empresa.objects.create(
            user=self.user_empresa,
            nombre="Metforja S.A.P.I. de C.V.",
            domicilio="Carr. Federal México Puebla KM 96.5",
            ciudad="San Mateo Cuanalá",
            estado="Puebla",
            telefono_oficina="2222210642",
            telefono_celular="2229998877",
            correo_contacto="recursos.humanos@metforja.com.mx",
            actividad_de_la_empresa="Fabricación de productos metálicos",
            giro=self.giro,
            sector=self.sector,
            status="aprobada",
            nombre_contacto="Lic. Rebeca Cortés",
            cargo_contacto="Jefa de RH",
        )

        user_admin = User.objects.create_user(
            email="admin_priv@uth.edu.mx", password="password123", rol="admin_uth", is_active=True
        )
        client_admin = APIClient()
        client_admin.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(user_admin).access_token}')

        campos_privados = [
            'domicilio', 'correo_contacto', 'telefono_oficina',
            'telefono_celular', 'nombre_contacto', 'cargo_contacto',
        ]

        # Visitante anonimo no tiene acceso al directorio ni al detalle de empresas (Req. #20)
        self.assertEqual(
            self.client_anon.get('/api/v1/profiles/empresas/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client_anon.get(f'/api/v1/profiles/empresas/{empresa.id}/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Egresado autenticado solo recibe nombre, ciudad, estado y giro (Req. #10)
        res = self.client_e1.get(f'/api/v1/profiles/empresas/{empresa.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['nombre'], empresa.nombre)
        self.assertEqual(res.data['ciudad'], 'San Mateo Cuanalá')
        self.assertEqual(res.data['estado'], 'Puebla')
        self.assertEqual(res.data['giro'], self.giro.nombre)
        for campo in campos_privados:
            self.assertNotIn(campo, res.data)

        # Admin UTH y la propia empresa SÍ deben recibir todos los datos completos
        for cliente in (client_admin, self.client_emp):
            res = cliente.get(f'/api/v1/profiles/empresas/{empresa.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data['ciudad'], 'San Mateo Cuanalá')
            self.assertEqual(res.data['estado'], 'Puebla')
            for campo in campos_privados:
                self.assertIn(campo, res.data)

    def test_control_activo_inactivo_y_reactivacion_admin_uth(self):
        """TARJETA #16: Admin UTH ve cuentas activas/inactivas, alterna estado y al reactivar renueva vigencia de 6 meses."""
        from datetime import timedelta
        from django.utils import timezone

        eg = Egresado.objects.create(
            user=self.user_egresado_1,
            matricula="2026777",
            curp="TEST77777777777777",
            telefono_celular="2227777777",
            domicilio="Huejotzingo",
            genero="M",
            carrera=self.carrera,
            habilidades="Python",
            es_verificado_padron=True,
        )
        self.assertIsNotNone(eg.folio_bolsa)
        self.assertTrue(eg.activo_bolsa)

        user_admin = User.objects.create_user(
            email="admin_toggle@uth.edu.mx", password="password123", rol="admin_uth", is_active=True
        )
        client_admin = APIClient()
        client_admin.credentials(HTTP_AUTHORIZATION=f'JWT {RefreshToken.for_user(user_admin).access_token}')

        # RBAC: El propio egresado y una empresa NO pueden cambiar el estado de cuenta (403 Forbidden)
        for cliente_no_admin in (self.client_e1, self.client_emp):
            res_forb = cliente_no_admin.patch(
                f'/api/v1/profiles/egresados/{eg.id}/cambiar-estado-cuenta/', {'activo': False}, format='json'
            )
            self.assertEqual(res_forb.status_code, status.HTTP_403_FORBIDDEN)

        # Admin UTH inactiva manualmente
        res_inact = client_admin.patch(
            f'/api/v1/profiles/egresados/{eg.id}/cambiar-estado-cuenta/', {'activo': False}, format='json'
        )
        self.assertEqual(res_inact.status_code, status.HTTP_200_OK)
        self.assertFalse(res_inact.data['activo_bolsa'])
        self.assertEqual(res_inact.data['motivo_inactividad'], 'manual')

        # Incluso si se aplica Denegar Acceso (DELETE), Admin UTH sigue viéndolo en el listado para poder reactivarlo
        res_del = client_admin.delete(f'/api/v1/profiles/egresados/{eg.id}/')
        self.assertEqual(res_del.status_code, status.HTTP_204_NO_CONTENT)

        res_list = client_admin.get('/api/v1/profiles/egresados/')
        ids_visibles = [item['id'] for item in res_list.data.get('results', res_list.data)]
        self.assertIn(eg.id, ids_visibles)

        # Simular vigencia vencida hace 20 días y reactivar desde Admin UTH -> nueva vigencia a +180 días
        Egresado.objects.filter(pk=eg.pk).update(
            vigencia_hasta=timezone.now() - timedelta(days=20),
            aviso_vencimiento_enviado=True,
        )
        res_react = client_admin.patch(
            f'/api/v1/profiles/egresados/{eg.id}/cambiar-estado-cuenta/', {'activo': True}, format='json'
        )
        self.assertEqual(res_react.status_code, status.HTTP_200_OK)
        eg.refresh_from_db()
        eg.user.refresh_from_db()
        self.assertTrue(eg.activo_bolsa)
        self.assertIsNone(eg.motivo_inactividad)
        self.assertFalse(eg.aviso_vencimiento_enviado)
        self.assertTrue(eg.user.is_active)
        self.assertIsNone(eg.user.deactivated_at)
        self.assertGreater(eg.vigencia_hasta, timezone.now() + timedelta(days=179))

    def test_migracion_empresa_tipo_empresa_idempotente_y_reversible(self):
        """D2: RunPython copia exactamente Privado/Público/Social / ONG/Educativo y deja vacío si no coincide."""
        from importlib import import_module
        from types import SimpleNamespace
        from django.apps import apps
        from django.db import connection

        migracion = import_module('profiles.migrations.0002_empresa_tipo_empresa')
        editor = SimpleNamespace(connection=connection)

        casos = [
            ('Privado', 'PRIVADA'),
            ('Público', 'PUBLICA'),
            ('Social / ONG', 'SOCIAL'),
            ('Educativo', 'EDUCATIVA'),
            ('Automotriz', ''),
        ]
        empresas_creadas = {}
        for idx, (nombre_sector, esperado) in enumerate(casos, start=1):
            sector_obj, _ = Sector.objects.get_or_create(nombre=nombre_sector)
            u = User.objects.create_user(
                email=f"tipo_emp_{idx}@empresa.test",
                password="password123",
                rol="empresa",
                is_active=True,
            )
            emp = Empresa.objects.create(
                user=u,
                nombre=f"Org {idx}",
                domicilio="Calle Test 1",
                correo_contacto=f"tipo_emp_{idx}@empresa.test",
                actividad_de_la_empresa="Actividad",
                giro=self.giro,
                sector=sector_obj,
                nombre_contacto="Contacto",
                cargo_contacto="RH",
            )
            empresas_creadas[nombre_sector] = (emp, esperado)

        # Ejecutar dos veces para verificar idempotencia
        migracion.poblar_tipo_empresa(apps, editor)
        migracion.poblar_tipo_empresa(apps, editor)

        for nombre_sector, (emp, esperado) in empresas_creadas.items():
            emp.refresh_from_db()
            self.assertEqual(emp.tipo_empresa, esperado, f"Fallo en sector '{nombre_sector}'")

        # Verificar que un valor ya asignado manualmente no se sobreescribe
        emp_priv, _ = empresas_creadas['Privado']
        emp_priv.tipo_empresa = 'EDUCATIVA'
        emp_priv.save(update_fields=['tipo_empresa'])
        migracion.poblar_tipo_empresa(apps, editor)
        emp_priv.refresh_from_db()
        self.assertEqual(emp_priv.tipo_empresa, 'EDUCATIVA')

        # Verificar reversibilidad
        migracion.revertir_tipo_empresa(apps, editor)
        for _, (emp, _) in empresas_creadas.items():
            emp.refresh_from_db()
            self.assertEqual(emp.tipo_empresa, '')