import os
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from django.http import FileResponse
from .models import Egresado, DocumentoEgresado, Empresa, PadronEgresado
from .serializers import (
    EgresadoSerializer, DocumentoEgresadoSerializer, EmpresaSerializer, EmpresaStatusSerializer,
    PadronEgresadoSerializer
)
from .permissions import IsOwnerOrReadOnly
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError, NotFound
import openpyxl

# Create your views here.

class EgresadoViewSet(viewsets.ModelViewSet):
    serializer_class = EgresadoSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrReadOnly]

    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    filterset_fields = ['carrera', 'es_verificado_padron', 'colocado', 'nivel_estudios', 'activo_bolsa', 'motivo_inactividad']
    
    # Podemos buscar por matrícula, curp, correo o cruzar a la tabla User para buscar por nombre
    search_fields = [
        'matricula', 
        'curp', 
        'folio_bolsa',
        'user__email',
        'user__nombres', 
        'user__apellido_paterno', 
        'user__apellido_materno'
    ]
    
    ordering_fields = ['id', 'matricula', 'folio_bolsa']
    ordering = ['-id']

    def create(self, request, *args, **kwargs):
        if hasattr(request.user, 'egresado'):
            serializer = self.get_serializer(request.user.egresado)
            return Response(serializer.data, status=status.HTTP_200_OK)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        user = self.request.user
        if user.rol not in ['egresado', 'soporte_ti', 'admin_uth'] and not user.is_superuser:
            raise PermissionDenied("Tu cuenta no tiene rol de Egresado para crear este perfil.")
        if hasattr(user, 'egresado'):
            raise ValidationError("Ya tienes un perfil de egresado asociado a tu cuenta.")
        
        # Validación de dos factores contra el Padrón Institucional:
        # Si la matrícula existe en el padrón, se valida automáticamente.
        # Si no existe, se permite el registro pero queda en espera de validación manual (es_verificado_padron=False).
        matricula = serializer.validated_data.get('matricula', '').strip()
        existe_en_padron = PadronEgresado.objects.filter(matricula__iexact=matricula).exists()
        
        serializer.save(user=user, es_verificado_padron=existe_en_padron)

    def get_queryset(self):
        qs = (
            Egresado.objects.select_related('user', 'carrera')
            .prefetch_related('documentos_precargados')
        )
        user = self.request.user
        if user.is_authenticated and (getattr(user, 'rol', None) in ['admin_uth', 'soporte_ti'] or user.is_superuser):
            return qs.all()
        return qs.filter(user__deactivated_at__isnull=True)

    @action(detail=False, methods=['get', 'patch'], permission_classes=[IsAuthenticated])
    def me(self, request):
        """Obtiene o actualiza el perfil del egresado autenticado."""
        if not hasattr(request.user, 'egresado'):
            raise NotFound("No cuentas con un perfil de egresado registrado.")
        
        egresado = request.user.egresado
        egresado.verificar_vigencia()

        if request.method == 'GET':
            serializer = self.get_serializer(egresado)
            return Response(serializer.data)
        
        elif request.method == 'PATCH':
            user = request.user
            user_updated = False
            for f in ['nombres', 'apellido_paterno', 'apellido_materno']:
                if f in request.data and request.data[f]:
                    setattr(user, f, request.data[f])
                    user_updated = True
            if user_updated:
                user.save()

            uploaded_doc = request.FILES.get('documentos')
            nombre_doc = request.data.get('nombre_documento', '').strip()

            serializer = self.get_serializer(egresado, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            egresado = serializer.save()

            # Si el egresado corrigió su matrícula y aún no estaba verificado, revalidar contra el Padrón Oficial
            if not egresado.es_verificado_padron and egresado.matricula:
                if PadronEgresado.objects.filter(matricula__iexact=egresado.matricula.strip()).exists():
                    egresado.es_verificado_padron = True
                    egresado.save(update_fields=['es_verificado_padron'])

            if uploaded_doc:
                if not nombre_doc:
                    raw_name = os.path.splitext(os.path.basename(uploaded_doc.name))[0]
                    nombre_doc = raw_name.replace('_', ' ').strip() or "Documento Adicional"
                DocumentoEgresado.objects.create(
                    egresado=egresado,
                    nombre=nombre_doc[:150],
                    archivo=uploaded_doc
                )

            return Response(self.get_serializer(egresado).data)

    @action(detail=False, methods=['get', 'delete'], url_path='me/cv', permission_classes=[IsAuthenticated])
    def me_cv(self, request):
        """Descarga o elimina el CV del egresado autenticado."""
        if not hasattr(request.user, 'egresado'):
            raise NotFound("No cuentas con un perfil de egresado registrado.")
        
        egresado = request.user.egresado
        if request.method == 'GET':
            if not egresado.cv:
                raise NotFound("No cuentas con un currículum vitae registrado.")
            try:
                archivo = egresado.cv.open('rb')
                response = FileResponse(archivo, content_type='application/pdf')
                nombre_archivo = os.path.basename(egresado.cv.name)
                response['Content-Disposition'] = f'inline; filename="{nombre_archivo}"'
                return response
            except FileNotFoundError:
                raise NotFound("El archivo físico del currículum no fue encontrado en el servidor.")
        
        elif request.method == 'DELETE':
            if egresado.cv:
                egresado.cv.delete(save=True)
            return Response({"detail": "Currículum eliminado correctamente."}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get', 'post', 'delete'], url_path='me/documentos', permission_classes=[IsAuthenticated])
    def me_documentos(self, request):
        """Sube, descarga o elimina documentos adicionales pre-cargados del egresado autenticado."""
        if not hasattr(request.user, 'egresado'):
            raise NotFound("No cuentas con un perfil de egresado registrado.")

        egresado = request.user.egresado
        doc_id = request.query_params.get('doc_id')

        if request.method == 'POST':
            archivo_subido = request.FILES.get('archivo') or request.FILES.get('documentos')
            if not archivo_subido:
                raise ValidationError({"detail": "Debes adjuntar un archivo PDF válido."})
            nombre_doc = request.data.get('nombre', '').strip() or request.data.get('nombre_documento', '').strip()
            if not nombre_doc:
                raw_name = os.path.splitext(os.path.basename(archivo_subido.name))[0]
                nombre_doc = raw_name.replace('_', ' ').strip() or "Documento Adicional"

            DocumentoEgresado.objects.create(
                egresado=egresado,
                nombre=nombre_doc[:150],
                archivo=archivo_subido
            )
            return Response(self.get_serializer(egresado).data, status=status.HTTP_201_CREATED)

        elif request.method == 'GET':
            target_file = None
            if doc_id:
                doc_obj = egresado.documentos_precargados.filter(id=doc_id).first()
                if not doc_obj or not doc_obj.archivo:
                    raise NotFound("El documento solicitado no existe.")
                target_file = doc_obj.archivo
            else:
                latest_doc = egresado.documentos_precargados.first()
                if latest_doc and latest_doc.archivo:
                    target_file = latest_doc.archivo

            if not target_file:
                raise NotFound("No cuentas con documentos adicionales cargados.")
            try:
                archivo = target_file.open('rb')
                response = FileResponse(archivo, content_type='application/pdf')
                nombre_archivo = os.path.basename(target_file.name)
                response['Content-Disposition'] = f'inline; filename="{nombre_archivo}"'
                return response
            except FileNotFoundError:
                raise NotFound("El archivo físico de documentos no fue encontrado en el servidor.")

        elif request.method == 'DELETE':
            if doc_id:
                doc_obj = egresado.documentos_precargados.filter(id=doc_id).first()
                if not doc_obj:
                    raise NotFound("El documento indicado no existe.")
                doc_obj.delete()
                return Response(self.get_serializer(egresado).data, status=status.HTTP_200_OK)
            else:
                egresado.documentos_precargados.all().delete()
                return Response({"detail": "Documentos adicionales eliminados correctamente."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'])
    def cv(self, request, pk=None):
        """Endpoint protegido para que el Frontend visualice o descargue el CV."""
        egresado = self.get_object()
        if not egresado.cv:
            raise NotFound("El egresado no cuenta con currículum vitae registrado.")
        
        user = request.user
        es_duenio = hasattr(user, 'egresado') and user.egresado == egresado
        es_admin = user.rol in ['admin_uth', 'soporte_ti'] or user.is_superuser
        # Una empresa solo puede ver el CV si el egresado tiene una postulación enviada a su empresa
        es_empresa_autorizada = (
            hasattr(user, 'empresa') and 
            egresado.postulaciones.filter(
                vacante__empresa=user.empresa,
                estado__in=['enviada_empresa', 'Aceptada', 'Rechazada']
            ).exists()
        )

        if not (es_duenio or es_admin or es_empresa_autorizada):
            raise PermissionDenied("No tienes autorización para consultar el currículum de este egresado.")

        try:
            archivo = egresado.cv.open('rb')
            response = FileResponse(archivo, content_type='application/pdf')
            nombre_archivo = os.path.basename(egresado.cv.name)
            response['Content-Disposition'] = f'inline; filename="{nombre_archivo}"'
            return response
        except FileNotFoundError:
            raise NotFound("El archivo físico del currículum no fue encontrado en el servidor.")

    @action(detail=True, methods=['get'])
    def documentos(self, request, pk=None):
        """Endpoint protegido para visualizar documentos anexos para el empleo del egresado."""
        egresado = self.get_object()
        doc_id = request.query_params.get('doc_id')

        user = request.user
        es_duenio = hasattr(user, 'egresado') and user.egresado == egresado
        es_admin = user.rol in ['admin_uth', 'soporte_ti'] or user.is_superuser
        es_empresa_autorizada = (
            hasattr(user, 'empresa') and 
            egresado.postulaciones.filter(
                vacante__empresa=user.empresa,
                estado__in=['enviada_empresa', 'Aceptada', 'Rechazada']
            ).exists()
        )

        if not (es_duenio or es_admin or es_empresa_autorizada):
            raise PermissionDenied("No tienes autorización para consultar los documentos de este egresado.")

        target_file = None
        if doc_id:
            doc_obj = egresado.documentos_precargados.filter(id=doc_id).first()
            if not doc_obj or not doc_obj.archivo:
                raise NotFound("El documento solicitado no existe.")
            target_file = doc_obj.archivo
        else:
            latest_doc = egresado.documentos_precargados.first()
            if latest_doc and latest_doc.archivo:
                target_file = latest_doc.archivo

        if not target_file:
            raise NotFound("El egresado no cuenta con documentos adicionales cargados.")

        try:
            archivo = target_file.open('rb')
            response = FileResponse(archivo, content_type='application/pdf')
            nombre_archivo = os.path.basename(target_file.name)
            response['Content-Disposition'] = f'inline; filename="{nombre_archivo}"'
            return response
        except FileNotFoundError:
            raise NotFound("El archivo físico de documentos no fue encontrado en el servidor.")

    @action(detail=True, methods=['patch'], url_path='verificar-padron')
    def verificar_padron(self, request, pk=None):
        """Permite al Administrador UTH validar o revocar manualmente la verificación en padrón."""
        if request.user.rol not in ['admin_uth', 'soporte_ti'] and not request.user.is_superuser:
            raise PermissionDenied("Solo administradores de la UTH pueden modificar la verificación de padrón.")

        egresado = self.get_object()
        nuevo_valor = bool(request.data.get('es_verificado_padron', True))
        egresado.es_verificado_padron = nuevo_valor
        egresado.save(update_fields=['es_verificado_padron'])

        # Si se valida manualmente como egresado oficial, sincronizar con PadronEgresado si no existe aún
        if nuevo_valor and egresado.matricula:
            nombre_completo = (
                f"{egresado.user.nombres} {egresado.user.apellido_paterno} {egresado.user.apellido_materno}".strip()
            )
            PadronEgresado.objects.get_or_create(
                matricula=egresado.matricula,
                defaults={
                    'nombre': nombre_completo or 'Egresado Validado Manualmente',
                    'carrera': egresado.carrera.nombre if egresado.carrera_id else 'UTH',
                    'nivel': egresado.nivel_estudios,
                    'genero': egresado.genero,
                    'curp': egresado.curp,
                    'domicilio': egresado.domicilio,
                    'correo_personal': egresado.user.email,
                    'telefono_movil': egresado.telefono_celular,
                    'estatus_titulacion': 'Validado Manualmente por Vinculación UTH',
                }
            )

        return Response(EgresadoSerializer(egresado).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['patch'], url_path='cambiar-estado-cuenta')
    def cambiar_estado_cuenta(self, request, pk=None):
        """
        Permite al Administrador UTH activar (reactivando vigencia de 6 meses)
        o inactivar en Bolsa la cuenta de un egresado sin pasar por Django Admin.
        """
        if request.user.rol not in ['admin_uth', 'soporte_ti'] and not request.user.is_superuser:
            raise PermissionDenied("Solo administradores de la UTH pueden activar o inactivar cuentas de egresados.")

        raw_activo = request.data.get('activo', None)
        if raw_activo is None:
            raise ValidationError({"activo": "Debes indicar el estado deseado ('activo': true o false)."})

        activar = raw_activo is True or (isinstance(raw_activo, str) and raw_activo.strip().lower() in ['true', '1'])
        egresado = self.get_object()

        if activar:
            from datetime import timedelta
            from notificaciones.utils import enviar_correo_institucional

            egresado.user.is_active = True
            egresado.user.deactivated_at = None
            egresado.user.save(update_fields=['is_active', 'deactivated_at'])

            egresado.activo_bolsa = True
            egresado.motivo_inactividad = None
            egresado.vigencia_hasta = timezone.now() + timedelta(days=180)
            egresado.aviso_vencimiento_enviado = False
            egresado.save(update_fields=[
                'activo_bolsa',
                'motivo_inactividad',
                'vigencia_hasta',
                'aviso_vencimiento_enviado',
            ])

            if egresado.user and egresado.user.email:
                enviar_correo_institucional(
                    subject="[UTH Bolsa de Trabajo] Tu cuenta ha sido reactivada por 6 meses",
                    template_name='emails/reactivacion_cuenta_egresado.html',
                    context={'egresado': egresado},
                    recipient_list=[egresado.user.email],
                )
        else:
            ahora = timezone.now()
            egresado.user.is_active = False
            egresado.user.deactivated_at = ahora
            egresado.user.save(update_fields=['is_active', 'deactivated_at'])

            egresado.activo_bolsa = False
            egresado.motivo_inactividad = 'manual'
            egresado.save(update_fields=['activo_bolsa', 'motivo_inactividad'])

        return Response(EgresadoSerializer(egresado, context={'request': request}).data, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        # Denegación total de acceso (bloquea inicio de sesión y marca cuenta como acceso_denegado)
        instance = self.get_object()

        instance.user.is_active = False
        instance.user.deactivated_at = timezone.now()
        instance.user.save(update_fields=['is_active', 'deactivated_at'])

        instance.activo_bolsa = False
        instance.motivo_inactividad = 'acceso_denegado'
        instance.save(update_fields=['activo_bolsa', 'motivo_inactividad'])

        return Response(status=status.HTTP_204_NO_CONTENT)

class EmpresaViewSet(viewsets.ModelViewSet):
    serializer_class = EmpresaSerializer
    # Acceso estrictamente autenticado para lectura y escritura de organizaciones.
    permission_classes = [IsAuthenticated, IsOwnerOrReadOnly]

    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    filterset_fields = ['giro', 'sector', 'status']
    
    search_fields = [
        'nombre', 
        'actividad_de_la_empresa', 
        'ciudad', 
        'estado',
    ]
    
    # Permitimos ordenar por status para que los admins vean rápido las "pendientes"
    ordering_fields = ['nombre', 'status', 'id']
    ordering = ['-id']

    def create(self, request, *args, **kwargs):
        if hasattr(request.user, 'empresa'):
            serializer = self.get_serializer(request.user.empresa)
            return Response(serializer.data, status=status.HTTP_200_OK)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        if self.request.user.rol not in ['empresa', 'soporte_ti', 'admin_uth'] and not self.request.user.is_superuser:
            raise PermissionDenied("Tu cuenta no tiene rol de Empresa para crear este perfil.")
        if hasattr(self.request.user, 'empresa'):
            raise ValidationError("Ya tienes un perfil de empresa asociado a tu cuenta.")
        # Asignar el usuario autenticado al crear una empresa
        serializer.save(user=self.request.user)

    def get_queryset(self):
        user = self.request.user
        if user.is_authenticated and (getattr(user, 'rol', None) in ['admin_uth', 'soporte_ti'] or user.is_superuser):
            return Empresa.objects.filter(user__deactivated_at__isnull=True)
        return Empresa.objects.filter(user__deactivated_at__isnull=True, status='aprobada')

    @action(detail=False, methods=['get', 'patch'], permission_classes=[IsAuthenticated])
    def me(self, request):
        """Obtiene o actualiza el perfil corporativo de la empresa autenticada."""
        if not hasattr(request.user, 'empresa'):
            raise NotFound("No cuentas con un perfil de empresa registrado.")
        
        empresa = request.user.empresa
        if request.method == 'GET':
            serializer = self.get_serializer(empresa)
            return Response(serializer.data)
        
        elif request.method == 'PATCH':
            serializer = self.get_serializer(empresa, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)
    
    def destroy(self, request, *args, **kwargs):
        #SOFT DELETE USANDO DEACTIVATED_AT DE USER
        instance = self.get_object()

        # lógica de borrado suave
        instance.user.deactivated_at = timezone.now()
        instance.user.save()

        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(
        detail=True, 
        methods=['patch'], 
        serializer_class=EmpresaStatusSerializer
    )
    def cambiar_status(self, request, pk=None):
        #RBAC
        if request.user.rol not in ['admin_uth', 'soporte_ti'] and not request.user.is_superuser:
            raise PermissionDenied("No tienes permisos para aprobar o rechazar empresas.")

        # get empresa específica
        empresa = self.get_object()

        # inyectar los datos del request en el serializer
        serializer = self.get_serializer(empresa, data=request.data, partial=True)
        
        # validar y guardar los cambios
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data, status=status.HTTP_200_OK)


class PadronEgresadoViewSet(viewsets.ModelViewSet):
    """
    Gestión del Padrón Oficial de Egresados UTH.
    Acceso restringido a Administradores UTH y Soporte TI.
    Permite la importación masiva desde archivos Excel (.xlsx) de 78 columnas.
    """
    queryset = PadronEgresado.objects.all()
    serializer_class = PadronEgresadoSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    filterset_fields = ['carrera', 'nivel', 'periodo', 'anio_egreso', 'estatus_titulacion']
    search_fields = ['matricula', 'nombre', 'curp', 'correo_personal', 'correo_escolares']
    ordering_fields = ['matricula', 'nombre', 'anio_egreso', 'fecha_importacion']
    ordering = ['-fecha_importacion', 'matricula']

    def check_admin_permission(self):
        user = self.request.user
        if user.rol not in ['admin_uth', 'soporte_ti'] and not user.is_superuser:
            raise PermissionDenied("Solo el personal administrativo de la UTH tiene acceso al Padrón Oficial.")

    def get_queryset(self):
        self.check_admin_permission()
        return self.queryset.all()

    def perform_create(self, serializer):
        self.check_admin_permission()
        serializer.save()

    def perform_update(self, serializer):
        self.check_admin_permission()
        serializer.save()

    def perform_destroy(self, instance):
        self.check_admin_permission()
        instance.delete()

    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser, FormParser])
    def importar(self, request):
        """
        Carga masiva de egresados desde archivo Excel (.xlsx).
        Lee las columnas del formato de Servicios Escolares / Encuesta de Seguimiento (78 columnas)
        y ejecuta un Upsert por matrícula.
        """
        self.check_admin_permission()

        archivo = request.FILES.get('archivo') or request.FILES.get('file')
        if not archivo:
            raise ValidationError({"archivo": "Debe proporcionar un archivo Excel (.xlsx)."})

        if not archivo.name.endswith(('.xlsx', '.xlsm')):
            raise ValidationError({"archivo": "Formato no válido. Debe ser un archivo .xlsx."})

        try:
            wb = openpyxl.load_workbook(archivo, data_only=True)
            sheet = wb['Hoja3'] if 'Hoja3' in wb.sheetnames else wb.active
        except Exception as e:
            raise ValidationError({"archivo": f"Error al abrir el archivo Excel: {str(e)}"})

        # Mapear encabezados de la fila 1
        headers = {}
        for col_idx in range(1, sheet.max_column + 1):
            val = sheet.cell(row=1, column=col_idx).value
            if val:
                headers[str(val).strip().lower()] = col_idx

        col_matricula = headers.get('matricula')
        if not col_matricula:
            raise ValidationError({"archivo": "El archivo no contiene la columna obligatoria 'Matricula'."})

        col_nombre = headers.get('nombre')
        col_carrera = headers.get('carrera')
        col_periodo = headers.get('periodo')
        col_anio = headers.get('año egreso') or headers.get('anio egreso')
        col_estatus = headers.get('estatus')
        col_estatus_tsu = headers.get('estatus tsu')
        col_etnia = headers.get('etnia indígena') or headers.get('etnia indigena')
        col_discapacidad = headers.get('discapacidad')
        col_genero = headers.get('género') or headers.get('genero')
        col_nivel = headers.get('nivel')
        col_tel_escolares = headers.get('tel escolares')
        col_correo_escolares = headers.get('correo escolares')
        col_domicilio = headers.get('domicilio')
        col_estado = headers.get('estado domicilio')
        col_municipio = headers.get('municipio')
        col_curp = headers.get('curp')
        col_fecha_nac = headers.get('fecha nacimiento')
        col_trabaja = headers.get('¿actualmente trabaja?') or headers.get('actualmente trabaja')
        col_correo_personal = headers.get('correo electrónico') or headers.get('correo electronico')
        col_tel_movil = headers.get('teléfono móvil') or headers.get('telefono movil')

        def get_val(row, col_idx):
            if not col_idx:
                return None
            v = sheet.cell(row=row, column=col_idx).value
            return str(v).strip() if v is not None else None

        creados = 0
        actualizados = 0
        omitidos = 0
        matriculas_procesadas = []

        for row_idx in range(2, sheet.max_row + 1):
            mat_raw = get_val(row_idx, col_matricula)
            if not mat_raw:
                omitidos += 1
                continue

            mat = mat_raw.split('.')[0] if '.' in mat_raw else mat_raw
            if not mat:
                omitidos += 1
                continue

            datos = {
                'nombre': get_val(row_idx, col_nombre) or "Sin Nombre",
                'carrera': get_val(row_idx, col_carrera) or "Sin Carrera",
                'periodo': get_val(row_idx, col_periodo),
                'anio_egreso': get_val(row_idx, col_anio),
                'estatus_titulacion': get_val(row_idx, col_estatus),
                'estatus_tsu': get_val(row_idx, col_estatus_tsu),
                'etnia_indigena': get_val(row_idx, col_etnia),
                'discapacidad': get_val(row_idx, col_discapacidad),
                'genero': get_val(row_idx, col_genero),
                'nivel': get_val(row_idx, col_nivel),
                'tel_escolares': get_val(row_idx, col_tel_escolares),
                'correo_escolares': get_val(row_idx, col_correo_escolares),
                'domicilio': get_val(row_idx, col_domicilio),
                'estado_domicilio': get_val(row_idx, col_estado),
                'municipio': get_val(row_idx, col_municipio),
                'curp': get_val(row_idx, col_curp),
                'fecha_nacimiento': get_val(row_idx, col_fecha_nac),
                'trabaja_actualmente': get_val(row_idx, col_trabaja),
                'correo_personal': get_val(row_idx, col_correo_personal),
                'telefono_movil': get_val(row_idx, col_tel_movil),
            }

            obj, created = PadronEgresado.objects.update_or_create(
                matricula=mat,
                defaults=datos
            )
            if created:
                creados += 1
            else:
                actualizados += 1
            matriculas_procesadas.append(mat)

        # Sincronizar automáticamente con las cuentas de egresados existentes
        if matriculas_procesadas:
            Egresado.objects.filter(matricula__in=matriculas_procesadas).update(es_verificado_padron=True)

        return Response({
            "mensaje": "Importación del Padrón completada exitosamente.",
            "total_filas_procesadas": len(matriculas_procesadas),
            "creados": creados,
            "actualizados": actualizados,
            "omitidos": omitidos
        }, status=status.HTTP_200_OK)