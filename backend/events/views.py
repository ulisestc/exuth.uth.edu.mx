import secrets
from decimal import Decimal, InvalidOperation

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from core.models import AreaEstudio, Giro, Sector
from profiles.models import Egresado, Empresa
from vacantes.models import Colocacion, Postulacion, Vacante

from .models import Evento
from .permissions import IsAdminOrReadOnly
from .serializers import (
    EventoColocacionOperacionSerializer,
    EventoEmpresaOperacionSerializer,
    EventoPostulacionOperacionSerializer,
    EventoSerializer,
    EventoVacanteOperacionSerializer,
)

User = get_user_model()


def _require_admin(request):
    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        raise PermissionDenied("Debes iniciar sesión para operar este recurso.")
    if user.rol not in ['admin_uth', 'soporte_ti'] and not user.is_superuser:
        raise PermissionDenied("Solo el personal administrativo de la UTH puede gestionar la operación de eventos.")


def _calcular_contadores_evento(evento):
    return {
        'empresas': evento.empresas_participantes.count(),
        'vacantes': Vacante.objects.filter(evento=evento).count(),
        'postulaciones': Postulacion.objects.filter(
            Q(evento=evento) | Q(vacante__evento=evento)
        ).distinct().count(),
        'colocaciones': Colocacion.objects.filter(evento=evento).count(),
    }


def _parse_decimal_opcional(valor, campo):
    if valor in (None, ''):
        return None
    try:
        dec = Decimal(str(valor))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({campo: "Ingresa un monto numérico válido."})
    if dec < 0:
        raise ValidationError({campo: "El monto no puede ser negativo."})
    return dec


class EventoViewSet(viewsets.ModelViewSet):
    queryset = Evento.objects.all()
    serializer_class = EventoSerializer
    permission_classes = [IsAdminOrReadOnly]

    filterset_fields = ['is_active', 'tipo_evento']
    search_fields = ['nombre', 'descripcion', 'lugar']
    ordering_fields = ['fecha_inicio', 'id', 'nombre']
    ordering = ['-fecha_inicio', '-id']

    @action(
        detail=False,
        methods=['get'],
        url_path='resumen-operacion',
        permission_classes=[permissions.IsAuthenticated],
    )
    def resumen_operacion(self, request):
        """Contadores agregados por evento para tarjetas de administración."""
        _require_admin(request)

        eventos_ids = list(Evento.objects.values_list('id', flat=True))
        resumen = {
            str(eid): {'empresas': 0, 'vacantes': 0, 'postulaciones': 0, 'colocaciones': 0}
            for eid in eventos_ids
        }

        for row in Evento.objects.annotate(c=Count('empresas_participantes', distinct=True)).values('id', 'c'):
            resumen[str(row['id'])]['empresas'] = row['c']

        for row in Vacante.objects.filter(evento__isnull=False).values('evento_id').annotate(c=Count('id')):
            key = str(row['evento_id'])
            if key in resumen:
                resumen[key]['vacantes'] = row['c']

        post_map = {}
        for row in Postulacion.objects.filter(
            Q(evento__isnull=False) | Q(vacante__evento__isnull=False)
        ).values_list('id', 'evento_id', 'vacante__evento_id'):
            pid, ev_id, vac_ev_id = row
            for target_id in {ev_id, vac_ev_id}:
                if target_id is not None:
                    post_map.setdefault(target_id, set()).add(pid)
        for ev_id, pids in post_map.items():
            key = str(ev_id)
            if key in resumen:
                resumen[key]['postulaciones'] = len(pids)

        for row in Colocacion.objects.filter(evento__isnull=False).values('evento_id').annotate(c=Count('id')):
            key = str(row['evento_id'])
            if key in resumen:
                resumen[key]['colocaciones'] = row['c']

        return Response(resumen, status=status.HTTP_200_OK)

    @action(
        detail=True,
        methods=['get'],
        url_path='operacion',
        permission_classes=[permissions.IsAuthenticated],
    )
    def operacion(self, request, pk=None):
        """Consola operativa completa de un evento (solo admin_uth / soporte_ti)."""
        _require_admin(request)
        evento = self.get_object()

        empresas = evento.empresas_participantes.select_related('giro', 'sector').order_by('nombre')
        vacantes = (
            Vacante.objects.filter(evento=evento)
            .select_related('empresa', 'area_estudio')
            .annotate(num_postulaciones=Count('postulaciones'))
            .order_by('-id')
        )
        colocaciones = (
            Colocacion.objects.filter(evento=evento)
            .select_related(
                'egresado',
                'egresado__user',
                'egresado__carrera',
                'vacante',
                'vacante__empresa',
                'registrado_por',
            )
            .order_by('-fecha_colocacion', '-id')
        )
        colocados_pares = {
            (c.vacante_id, c.egresado_id)
            for c in colocaciones
            if c.vacante_id is not None
        }
        postulaciones = (
            Postulacion.objects.filter(Q(evento=evento) | Q(vacante__evento=evento))
            .select_related(
                'vacante',
                'vacante__empresa',
                'egresado',
                'egresado__user',
                'egresado__carrera',
                'registrada_manual_por',
            )
            .distinct()
            .order_by('-id')
        )

        contadores = {
            'empresas': empresas.count(),
            'vacantes': vacantes.count(),
            'postulaciones': postulaciones.count(),
            'colocaciones': colocaciones.count(),
        }

        return Response(
            {
                'evento': EventoSerializer(evento).data,
                'contadores': contadores,
                'empresas': EventoEmpresaOperacionSerializer(empresas, many=True).data,
                'vacantes': EventoVacanteOperacionSerializer(vacantes, many=True).data,
                'postulaciones': EventoPostulacionOperacionSerializer(
                    postulaciones,
                    many=True,
                    context={'colocados_pares': colocados_pares},
                ).data,
                'colocaciones': EventoColocacionOperacionSerializer(colocaciones, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=True,
        methods=['post'],
        url_path='empresas',
        permission_classes=[permissions.IsAuthenticated],
    )
    def empresas(self, request, pk=None):
        """Vincula una empresa existente o realiza alta rápida de empresa en el evento."""
        _require_admin(request)
        evento = self.get_object()
        data = request.data

        empresa_id = data.get('empresa_id') or data.get('empresa')
        crear_nueva = bool(data.get('crear_nueva'))

        if empresa_id and not crear_nueva:
            try:
                empresa = Empresa.objects.select_related('giro', 'sector').get(pk=empresa_id)
            except (Empresa.DoesNotExist, TypeError, ValueError):
                raise ValidationError({'empresa_id': "La empresa seleccionada no existe."})

            if evento.empresas_participantes.filter(pk=empresa.pk).exists():
                raise ValidationError({'empresa_id': "Esta empresa ya está vinculada al evento."})

            evento.empresas_participantes.add(empresa)
            return Response(
                {
                    'detail': f"Empresa «{empresa.nombre}» vinculada al evento.",
                    'empresa': EventoEmpresaOperacionSerializer(empresa).data,
                    'contadores': _calcular_contadores_evento(evento),
                },
                status=status.HTTP_201_CREATED,
            )

        # Alta rápida de empresa
        requeridos = [
            'nombre',
            'correo_contacto',
            'domicilio',
            'actividad_de_la_empresa',
            'giro',
            'sector',
            'nombre_contacto',
            'cargo_contacto',
        ]
        faltantes = [campo for campo in requeridos if not str(data.get(campo) or '').strip()]
        if faltantes:
            raise ValidationError(
                {campo: "Este campo es obligatorio para el alta rápida." for campo in faltantes}
            )

        correo = str(data['correo_contacto']).strip().lower()
        if User.objects.filter(email__iexact=correo).exists():
            raise ValidationError({'correo_contacto': "Ya existe una cuenta registrada con este correo."})

        try:
            giro = Giro.objects.get(pk=data['giro'])
        except (Giro.DoesNotExist, TypeError, ValueError):
            raise ValidationError({'giro': "Giro no válido."})

        try:
            sector = Sector.objects.get(pk=data['sector'])
        except (Sector.DoesNotExist, TypeError, ValueError):
            raise ValidationError({'sector': "Sector no válido."})

        tipo_empresa = str(data.get('tipo_empresa') or '').strip()
        tipos_validos = {code for code, _ in Empresa.TIPO_EMPRESA_CHOICES}
        if tipo_empresa and tipo_empresa not in tipos_validos:
            raise ValidationError({'tipo_empresa': "Tipo de empresa no válido."})

        with transaction.atomic():
            usuario = User.objects.create_user(
                email=correo,
                password=secrets.token_urlsafe(16),
                nombres=str(data['nombre_contacto']).strip()[:255],
                apellido_paterno=str(data['nombre']).strip()[:255],
                apellido_materno='UTH',
                rol='empresa',
                is_active=True,
            )
            empresa = Empresa.objects.create(
                user=usuario,
                nombre=str(data['nombre']).strip(),
                domicilio=str(data['domicilio']).strip(),
                ciudad=str(data.get('ciudad') or '').strip(),
                estado=str(data.get('estado') or 'Puebla').strip() or 'Puebla',
                telefono_oficina=(str(data.get('telefono_oficina') or '').strip() or None),
                telefono_celular=(str(data.get('telefono_celular') or '').strip() or None),
                correo_contacto=correo,
                actividad_de_la_empresa=str(data['actividad_de_la_empresa']).strip(),
                tipo_empresa=tipo_empresa,
                giro=giro,
                sector=sector,
                status='aprobada',
                nombre_contacto=str(data['nombre_contacto']).strip(),
                cargo_contacto=str(data['cargo_contacto']).strip(),
            )
            evento.empresas_participantes.add(empresa)

        return Response(
            {
                'detail': f"Empresa «{empresa.nombre}» creada y vinculada al evento.",
                'empresa': EventoEmpresaOperacionSerializer(empresa).data,
                'contadores': _calcular_contadores_evento(evento),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=['post'],
        url_path='vacantes',
        permission_classes=[permissions.IsAuthenticated],
    )
    def vacantes(self, request, pk=None):
        """Registra manualmente una vacante recopilada en el evento (origen='evento')."""
        _require_admin(request)
        evento = self.get_object()
        data = request.data

        empresa_id = data.get('empresa') or data.get('empresa_id')
        area_id = data.get('area_estudio') or data.get('area_estudio_id')
        titulo = str(data.get('titulo') or '').strip()

        if not empresa_id:
            raise ValidationError({'empresa': "Selecciona la empresa empleadora."})
        if not titulo:
            raise ValidationError({'titulo': "El nombre del puesto es obligatorio."})
        if not area_id:
            raise ValidationError({'area_estudio': "Selecciona el área de estudio."})

        try:
            empresa = Empresa.objects.get(pk=empresa_id)
        except (Empresa.DoesNotExist, TypeError, ValueError):
            raise ValidationError({'empresa': "La empresa seleccionada no existe."})

        try:
            area = AreaEstudio.objects.get(pk=area_id)
        except (AreaEstudio.DoesNotExist, TypeError, ValueError):
            raise ValidationError({'area_estudio': "El área de estudio seleccionada no existe."})

        sueldo_min = _parse_decimal_opcional(data.get('sueldo_minimo'), 'sueldo_minimo')
        sueldo_max = _parse_decimal_opcional(data.get('sueldo_maximo'), 'sueldo_maximo')
        if sueldo_min is not None and sueldo_max is not None and sueldo_min > sueldo_max:
            raise ValidationError({'sueldo_minimo': "El sueldo mínimo no puede ser mayor que el máximo."})

        try:
            num_candidatos = int(data.get('num_candidatos') or 1)
        except (TypeError, ValueError):
            raise ValidationError({'num_candidatos': "El número de candidatos debe ser un entero positivo."})
        if num_candidatos < 1:
            raise ValidationError({'num_candidatos': "El número de candidatos debe ser al menos 1."})

        nivel_estudios = data.get('nivel_estudios') or 'ING_LIC'
        if nivel_estudios not in dict(Vacante.NIVEL_ESTUDIOS_CHOICES):
            raise ValidationError({'nivel_estudios': "Nivel de estudios no válido."})

        modalidad = data.get('modalidad') or 'presencial'
        if modalidad not in dict(Vacante.MODALIDAD_CHOICES):
            raise ValidationError({'modalidad': "Modalidad no válida."})

        tipo_contratacion = data.get('tipo_contratacion') or 'tiempo_completo'
        if tipo_contratacion not in dict(Vacante.TIPO_CONTRATACION_CHOICES):
            raise ValidationError({'tipo_contratacion': "Tipo de contratación no válido."})

        salario_a_tratar = data.get('salario_a_tratar')
        if salario_a_tratar is None:
            salario_a_tratar = sueldo_min is None and sueldo_max is None

        with transaction.atomic():
            vacante = Vacante.objects.create(
                titulo=titulo,
                empresa=empresa,
                area_estudio=area,
                evento=evento,
                origen='evento',
                status='aprobada',
                tipo_contratacion=tipo_contratacion,
                modalidad=modalidad,
                num_candidatos=num_candidatos,
                horario_trabajo=str(data.get('horario_trabajo') or 'Por definir en entrevista').strip(),
                nivel_estudios=nivel_estudios,
                edad=str(data.get('edad') or 'Indistinto').strip(),
                genero=data.get('genero') or 'indistinto',
                estado_civil=data.get('estado_civil') or 'indistinto',
                experiencia=str(data.get('experiencia') or 'Acorde al puesto').strip(),
                conocimientos=str(data.get('conocimientos') or 'Acorde al puesto').strip(),
                habilidades=str(data.get('habilidades') or 'Acorde al puesto').strip(),
                actitudes=str(data.get('actitudes') or 'Responsabilidad y trabajo en equipo').strip(),
                responsabilidades=str(data.get('responsabilidades') or 'Actividades propias del puesto').strip(),
                sueldo_minimo=sueldo_min,
                sueldo_maximo=sueldo_max,
                salario_a_tratar=bool(salario_a_tratar),
                prestaciones=str(data.get('prestaciones') or 'Prestaciones de ley').strip(),
                incluye_transporte=bool(data.get('incluye_transporte', False)),
                incluye_comedor=bool(data.get('incluye_comedor', False)),
                documentos_requeridos=str(data.get('documentos_requeridos') or 'Currículum Vitae').strip(),
                persona_contacto=str(data.get('persona_contacto') or empresa.nombre_contacto or 'Vinculación UTH').strip(),
                entrevistador=str(data.get('entrevistador') or empresa.nombre_contacto or '').strip() or None,
                observaciones=str(data.get('observaciones') or '').strip() or None,
            )
            vacante.asignar_folio_fol()
            evento.empresas_participantes.add(empresa)

        return Response(
            {
                'detail': f"Vacante «{vacante.titulo}» registrada en el evento.",
                'vacante': EventoVacanteOperacionSerializer(vacante).data,
                'contadores': _calcular_contadores_evento(evento),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=['post'],
        url_path='postulaciones',
        permission_classes=[permissions.IsAuthenticated],
    )
    def postulaciones(self, request, pk=None):
        """Registra manualmente la postulación de un egresado en el evento (sin exigir CV PDF)."""
        _require_admin(request)
        evento = self.get_object()
        data = request.data

        vacante_id = data.get('vacante') or data.get('vacante_id')
        egresado_id = data.get('egresado') or data.get('egresado_id')

        if not vacante_id:
            raise ValidationError({'vacante': "Selecciona la vacante del evento."})
        if not egresado_id:
            raise ValidationError({'egresado': "Selecciona el egresado a postular."})

        try:
            vacante = Vacante.objects.select_related('empresa').get(pk=vacante_id, evento=evento)
        except (Vacante.DoesNotExist, TypeError, ValueError):
            raise ValidationError({'vacante': "La vacante no existe o no pertenece a este evento."})

        try:
            egresado = Egresado.objects.select_related('user', 'carrera').get(pk=egresado_id)
        except (Egresado.DoesNotExist, TypeError, ValueError):
            raise ValidationError({'egresado': "El egresado seleccionado no existe."})

        egresado.verificar_vigencia()
        if not egresado.activo_bolsa or not egresado.user.is_active or egresado.user.deactivated_at is not None:
            raise ValidationError(
                {'egresado': "No se puede postular un egresado con cuenta inactiva o vigencia vencida."}
            )
        if not egresado.es_verificado_padron:
            raise ValidationError(
                {'egresado': "El egresado debe estar verificado en el Padrón Oficial de Egresados UTH."}
            )

        if Postulacion.objects.filter(vacante=vacante, egresado=egresado).exists():
            raise ValidationError({'egresado': "Este egresado ya está postulado a la vacante seleccionada."})

        postulacion = Postulacion.objects.create(
            vacante=vacante,
            egresado=egresado,
            evento=evento,
            registrada_manual_por=request.user,
            estado='revision_uth',
            notas_uth=str(data.get('notas_uth') or 'Registro manual presencial en evento UTH.').strip(),
        )

        return Response(
            {
                'detail': "Postulación manual registrada correctamente.",
                'postulacion': EventoPostulacionOperacionSerializer(
                    postulacion,
                    context={'colocados_pares': set()},
                ).data,
                'contadores': _calcular_contadores_evento(evento),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=['post'],
        url_path='confirmar-contratado',
        permission_classes=[permissions.IsAuthenticated],
    )
    def confirmar_contratado(self, request, pk=None):
        """Confirma la contratación de un egresado en el evento creando Colocacion de forma atómica."""
        _require_admin(request)
        evento = self.get_object()
        data = request.data

        postulacion_id = data.get('postulacion_id') or data.get('postulacion')
        observaciones = str(data.get('observaciones') or '').strip()

        postulacion = None
        if postulacion_id:
            try:
                postulacion = Postulacion.objects.select_related(
                    'vacante', 'vacante__empresa', 'egresado', 'egresado__user', 'egresado__carrera'
                ).get(pk=postulacion_id)
            except (Postulacion.DoesNotExist, TypeError, ValueError):
                raise ValidationError({'postulacion_id': "La postulación especificada no existe."})
            if postulacion.evento_id != evento.id and postulacion.vacante.evento_id != evento.id:
                raise ValidationError({'postulacion_id': "La postulación no pertenece a este evento."})
            vacante = postulacion.vacante
            egresado = postulacion.egresado
        else:
            vacante_id = data.get('vacante') or data.get('vacante_id')
            egresado_id = data.get('egresado') or data.get('egresado_id')
            if not vacante_id:
                raise ValidationError({'vacante': "Se requiere una vacante del evento para confirmar la colocación."})
            if not egresado_id:
                raise ValidationError({'egresado': "Selecciona al egresado contratado."})
            try:
                vacante = Vacante.objects.select_related('empresa').get(pk=vacante_id, evento=evento)
            except (Vacante.DoesNotExist, TypeError, ValueError):
                raise ValidationError({'vacante': "La vacante no existe o no pertenece a este evento."})
            try:
                egresado = Egresado.objects.select_related('user', 'carrera').get(pk=egresado_id)
            except (Egresado.DoesNotExist, TypeError, ValueError):
                raise ValidationError({'egresado': "El egresado seleccionado no existe."})

        with transaction.atomic():
            if Colocacion.objects.filter(egresado=egresado, vacante=vacante).exists():
                raise ValidationError(
                    {'non_field_errors': "Ya existe una colocación registrada para este egresado en la vacante."}
                )

            if postulacion is None:
                postulacion = Postulacion.objects.filter(vacante=vacante, egresado=egresado).first()

            if postulacion is not None:
                campos_actualizar = []
                if postulacion.estado != 'Aceptada':
                    postulacion.estado = 'Aceptada'
                    campos_actualizar.append('estado')
                if postulacion.evento_id is None:
                    postulacion.evento = evento
                    campos_actualizar.append('evento')
                if campos_actualizar:
                    postulacion.save(update_fields=campos_actualizar)

            texto_obs = observaciones or (
                f"Colocación confirmada manualmente en evento «{evento.nombre}»."
            )
            try:
                colocacion = Colocacion.objects.create(
                    egresado=egresado,
                    vacante=vacante,
                    evento=evento,
                    registrado_por=request.user,
                    observaciones=texto_obs,
                )
            except IntegrityError:
                raise ValidationError(
                    {'non_field_errors': "Ya existe una colocación registrada para este egresado en la vacante."}
                )

        return Response(
            {
                'detail': "Contratación confirmada. El egresado quedó registrado como colocado e inactivo hasta reactivación.",
                'colocacion': EventoColocacionOperacionSerializer(colocacion).data,
                'contadores': _calcular_contadores_evento(evento),
            },
            status=status.HTTP_201_CREATED,
        )
