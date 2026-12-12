from rest_framework import serializers
from .models import Evento
from profiles.models import Empresa
from vacantes.models import Vacante, Postulacion, Colocacion


class EventoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Evento
        fields = [
            'id',
            'nombre',
            'tipo_evento',
            'fecha_inicio',
            'fecha_fin',
            'lugar',
            'descripcion',
            'is_active',
        ]


class EventoEmpresaOperacionSerializer(serializers.ModelSerializer):
    giro_nombre = serializers.ReadOnlyField(source='giro.nombre')
    sector_nombre = serializers.ReadOnlyField(source='sector.nombre')

    class Meta:
        model = Empresa
        fields = [
            'id',
            'nombre',
            'ciudad',
            'estado',
            'tipo_empresa',
            'giro_nombre',
            'sector_nombre',
            'correo_contacto',
            'telefono_oficina',
            'telefono_celular',
            'nombre_contacto',
            'cargo_contacto',
            'status',
        ]


class EventoVacanteOperacionSerializer(serializers.ModelSerializer):
    empresa_nombre = serializers.ReadOnlyField(source='empresa.nombre')
    area_estudio_nombre = serializers.ReadOnlyField(source='area_estudio.nombre')
    num_postulaciones = serializers.SerializerMethodField()

    def get_num_postulaciones(self, obj):
        if hasattr(obj, 'num_postulaciones'):
            return obj.num_postulaciones
        return obj.postulaciones.count()

    class Meta:
        model = Vacante
        fields = [
            'id',
            'clave_vacante',
            'folio_fol',
            'titulo',
            'empresa',
            'empresa_nombre',
            'area_estudio',
            'area_estudio_nombre',
            'nivel_estudios',
            'modalidad',
            'tipo_contratacion',
            'num_candidatos',
            'status',
            'origen',
            'fecha_registro',
            'num_postulaciones',
        ]


class EventoPostulacionOperacionSerializer(serializers.ModelSerializer):
    vacante_titulo = serializers.ReadOnlyField(source='vacante.titulo')
    vacante_clave = serializers.ReadOnlyField(source='vacante.clave_vacante')
    empresa_nombre = serializers.ReadOnlyField(source='vacante.empresa.nombre')
    egresado_nombre = serializers.SerializerMethodField()
    egresado_matricula = serializers.ReadOnlyField(source='egresado.matricula')
    egresado_folio = serializers.ReadOnlyField(source='egresado.folio_bolsa')
    egresado_carrera = serializers.ReadOnlyField(source='egresado.carrera.nombre')
    tiene_cv = serializers.SerializerMethodField()
    registrada_manual_por_email = serializers.SerializerMethodField()
    ya_colocado = serializers.SerializerMethodField()

    def get_egresado_nombre(self, obj):
        if obj.egresado and obj.egresado.user:
            u = obj.egresado.user
            return f"{u.nombres} {u.apellido_paterno} {u.apellido_materno}".strip()
        return "Egresado UTH"

    def get_tiene_cv(self, obj):
        return bool(obj.egresado and obj.egresado.cv)

    def get_registrada_manual_por_email(self, obj):
        return obj.registrada_manual_por.email if obj.registrada_manual_por else None

    def get_ya_colocado(self, obj):
        pares = self.context.get('colocados_pares')
        if pares is not None:
            return (obj.vacante_id, obj.egresado_id) in pares
        return Colocacion.objects.filter(vacante_id=obj.vacante_id, egresado_id=obj.egresado_id).exists()

    class Meta:
        model = Postulacion
        fields = [
            'id',
            'vacante',
            'vacante_titulo',
            'vacante_clave',
            'empresa_nombre',
            'egresado',
            'egresado_nombre',
            'egresado_matricula',
            'egresado_folio',
            'egresado_carrera',
            'estado',
            'tiene_cv',
            'notas_uth',
            'fecha_postulacion',
            'registrada_manual_por',
            'registrada_manual_por_email',
            'ya_colocado',
        ]


class EventoColocacionOperacionSerializer(serializers.ModelSerializer):
    egresado_nombre = serializers.SerializerMethodField()
    egresado_matricula = serializers.ReadOnlyField(source='egresado.matricula')
    egresado_folio = serializers.ReadOnlyField(source='egresado.folio_bolsa')
    egresado_carrera = serializers.ReadOnlyField(source='egresado.carrera.nombre')
    vacante_titulo = serializers.SerializerMethodField()
    vacante_clave = serializers.SerializerMethodField()
    empresa_nombre = serializers.SerializerMethodField()
    registrado_por_email = serializers.SerializerMethodField()

    def get_egresado_nombre(self, obj):
        if obj.egresado and obj.egresado.user:
            u = obj.egresado.user
            return f"{u.nombres} {u.apellido_paterno} {u.apellido_materno}".strip()
        return "Egresado UTH"

    def get_vacante_titulo(self, obj):
        return obj.vacante.titulo if obj.vacante else "Colocación Externa"

    def get_vacante_clave(self, obj):
        return obj.vacante.clave_vacante if obj.vacante else None

    def get_empresa_nombre(self, obj):
        return obj.vacante.empresa.nombre if obj.vacante and obj.vacante.empresa else "-"

    def get_registrado_por_email(self, obj):
        return obj.registrado_por.email if obj.registrado_por else None

    class Meta:
        model = Colocacion
        fields = [
            'id',
            'egresado',
            'egresado_nombre',
            'egresado_matricula',
            'egresado_folio',
            'egresado_carrera',
            'vacante',
            'vacante_titulo',
            'vacante_clave',
            'empresa_nombre',
            'fecha_colocacion',
            'observaciones',
            'registrado_por_email',
        ]
