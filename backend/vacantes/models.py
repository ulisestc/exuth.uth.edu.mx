import secrets
from django.db import IntegrityError, models, transaction
from django.db.models import Max
from django.conf import settings
from django.utils import timezone
from core.models import Giro, Sector, AreaEstudio, Carrera, Idioma
from profiles.models import Empresa, Egresado

class Vacante(models.Model):
    # CATÁLOGOS INTERNOS (CHOICES)
    STATUS_CHOICES = [
        ('pendiente', 'Pendiente de Aprobación'),
        ('aprobada', 'Aprobada'),
        ('rechazada', 'Rechazada'),
        ('cerrada', 'Cerrada / Concluida'),
    ]
    
    TIPO_CONTRATACION_CHOICES = [
        ('tiempo_completo', 'Tiempo Completo'),
        ('indeterminado', 'Contrato Indeterminado'),
        ('temporal', 'Temporal / Por Proyecto'),
        ('medio_tiempo', 'Medio Tiempo'),
    ]
    
    MODALIDAD_CHOICES = [
        ('presencial', 'Presencial'),
        ('home_office', 'Home Office (Remoto)'),
        ('hibrido', 'Híbrido'),
    ]

    NIVEL_ESTUDIOS_CHOICES = [
        ('TSU', 'Técnico Superior Universitario'),
        ('ING_LIC', 'Ingeniería / Licenciatura'),
        ('MTRIA', 'Maestría'),
    ]

    GENERO_CHOICES = [
        ('masculino', 'Masculino'),
        ('femenino', 'Femenino'),
        ('indistinto', 'Indistinto'),
    ]

    ESTADO_CIVIL_CHOICES = [
        ('soltero', 'Soltero(a)'),
        ('casado', 'Casado(a)'),
        ('indistinto', 'Indistinto'),
    ]

    ORIGEN_CHOICES = [
        ('bolsa_linea', 'Bolsa en Línea'),
        ('evento', 'Evento'),
    ]

    # 1. IDENTIFICACIÓN Y RELACIONES PRINCIPALES
    clave_vacante = models.CharField(max_length=30, unique=True, editable=False, verbose_name="Clave de Vacante")
    folio_fol = models.PositiveIntegerField(
        unique=True,
        null=True,
        blank=True,
        editable=False,
        verbose_name="Folio F.O.L.",
    )
    titulo = models.CharField(max_length=255, verbose_name="Nombre del Puesto")
    empresa = models.ForeignKey(Empresa, on_delete=models.CASCADE, related_name='vacantes', verbose_name="Empresa Empleadora")
    area_estudio = models.ForeignKey(AreaEstudio, on_delete=models.PROTECT, related_name='vacantes', verbose_name="Área de Estudio")
    evento = models.ForeignKey(
        'events.Evento',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='vacantes',
        verbose_name="Evento de Origen",
    )
    origen = models.CharField(
        max_length=20,
        choices=ORIGEN_CHOICES,
        default='bolsa_linea',
        db_index=True,
        verbose_name="Origen de la Vacante",
    )
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='pendiente', db_index=True, verbose_name="Estatus")
    fecha_registro = models.DateTimeField(auto_now_add=True, verbose_name="Fecha de Registro")

    # 2. ESPECIFICACIONES DEL PUESTO Y CONDICIONES DE CONTRATACIÓN
    tipo_contratacion = models.CharField(max_length=20, choices=TIPO_CONTRATACION_CHOICES, verbose_name="Tipo de Contratación")
    modalidad = models.CharField(max_length=15, choices=MODALIDAD_CHOICES, verbose_name="Modalidad de la Vacante")
    num_candidatos = models.PositiveIntegerField(default=1, verbose_name="Número de Candidatos(as) a Considerar")
    horario_trabajo = models.TextField(verbose_name="Horario y Días de Trabajo")

    # 3. PERFIL DEMOGRÁFICO Y ACADÉMICO DEL CANDIDATO(A)
    nivel_estudios = models.CharField(max_length=10, choices=NIVEL_ESTUDIOS_CHOICES, default='ING_LIC', verbose_name="Nivel de Estudios")
    edad = models.CharField(max_length=50, default="Indistinto", verbose_name="Edad Rango/Buscada")
    genero = models.CharField(max_length=15, choices=GENERO_CHOICES, default='indistinto', verbose_name="Género")
    estado_civil = models.CharField(max_length=15, choices=ESTADO_CIVIL_CHOICES, default='indistinto', verbose_name="Estado Civil")

    # 4. INCLUSIÓN Y COMPETENCIAS
    es_inclusiva = models.BooleanField(default=False, verbose_name="¿Es vacante inclusiva?")
    capacidades_especiales = models.TextField(blank=True, null=True, verbose_name="Descripción de Capacidades Especiales Consideradas")
    experiencia = models.TextField(verbose_name="Experiencia Previa Requerida")
    conocimientos = models.TextField(verbose_name="Conjunto de Conocimientos (Saberes)")
    habilidades = models.TextField(verbose_name="Habilidades Duras y Blandas")
    actitudes = models.TextField(verbose_name="Actitudes o Valores")
    responsabilidades = models.TextField(verbose_name="Conjunto de Actividades / Responsabilidades del Puesto")

    # 5. COMPENSACIÓN, BENEFICIOS Y DOCUMENTACIÓN
    sueldo_minimo = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, verbose_name="Sueldo Mínimo (MXN)")
    sueldo_maximo = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, verbose_name="Sueldo Máximo (MXN)")
    salario_a_tratar = models.BooleanField(default=False, verbose_name="¿Salario a tratar en entrevista?")
    prestaciones = models.TextField(verbose_name="Prestaciones y Beneficios")
    incluye_transporte = models.BooleanField(default=False, verbose_name="¿Incluye Transporte?")
    incluye_comedor = models.BooleanField(default=False, verbose_name="¿Incluye Comedor?")
    documentos_requeridos = models.TextField(verbose_name="Documentación requerida en entrevista / contratación")

    # 6. DATOS DE CONTACTO Y OBSERVACIONES
    persona_contacto = models.CharField(max_length=255, verbose_name="Persona de Contacto con la Organización")
    entrevistador = models.CharField(max_length=255, blank=True, null=True, verbose_name="Persona que realizará la entrevista")
    observaciones = models.TextField(blank=True, null=True, verbose_name="Observaciones Adicionales")

    def save(self, *args, **kwargs):
        if not self.clave_vacante:
            anio = timezone.now().year
            codigo_unico = secrets.token_hex(3).upper()
            self.clave_vacante = f"UTH-{anio}-VAC-{codigo_unico}"
        super().save(*args, **kwargs)

    def asignar_folio_fol(self, max_intentos=10):
        """
        Asigna un folio F.O.L. consecutivo de forma idempotente y segura ante concurrencia.

        La garantía real de unicidad reside en la restricción UNIQUE sobre ``folio_fol``
        combinada con reintentos ante ``IntegrityError`` (``select_for_update`` sobre un
        ``MAX`` no bloquea inserciones concurrentes ni aplica en SQLite). Cada intento usa
        un bloque ``transaction.atomic()`` independiente para no invalidar transacciones
        externas. La secuencia inicia en 1 (``MAX(folio_fol) + 1``) cuando no existen folios
        previos; el punto de inicio oficial se confirmará con UTH.
        """
        if self.pk is None:
            raise ValueError("La vacante debe estar guardada antes de asignar un folio F.O.L.")

        if self.folio_fol is not None:
            return self.folio_fol

        inicio = max(1, int(getattr(settings, 'UTH_FOL_INICIAL', 1)))
        for intento in range(max_intentos):
            try:
                with transaction.atomic():
                    ultimo = Vacante.objects.aggregate(max_folio=Max('folio_fol'))['max_folio'] or 0
                    siguiente = max(ultimo + 1, inicio)
                    actualizadas = Vacante.objects.filter(
                        pk=self.pk,
                        folio_fol__isnull=True,
                    ).update(folio_fol=siguiente)
                    if actualizadas == 0:
                        self.refresh_from_db(fields=['folio_fol'])
                        return self.folio_fol
                    self.folio_fol = siguiente
                    return self.folio_fol
            except IntegrityError:
                if intento == max_intentos - 1:
                    raise
                self.refresh_from_db(fields=['folio_fol'])
                if self.folio_fol is not None:
                    return self.folio_fol

        return self.folio_fol

    def __str__(self):
        return f"[{self.clave_vacante}] {self.titulo} - {self.empresa.nombre}"
    
class RequisitoIdioma(models.Model):
    NIVELES_MCER = [
        ('A1', 'A1 - Principiante'),
        ('A2', 'A2 - Básico'),
        ('B1', 'B1 - Pre-intermedio'),
        ('B2', 'B2 - Intermedio'),
        ('C1', 'C1 - Intermedio Avanzado'),
        ('C2', 'C2 - Avanzado / Nativo'),
    ]
    
    vacante = models.ForeignKey(Vacante, on_delete=models.CASCADE, related_name='requisitos_idioma')
    idioma = models.ForeignKey(Idioma, on_delete=models.CASCADE)
    nivel = models.CharField(max_length=2, choices=NIVELES_MCER, default='B1')
    obligatorio = models.BooleanField(default=False)

class Postulacion(models.Model):
    ESTADOS_POSTULACION = (
        ('revision_uth', 'En Revisión por UTH'),
        ('rechazada_uth', 'Rechazada por UTH'),
        ('enviada_empresa', 'Enviada a Empresa'),
        ('Aceptada', 'Aceptada'),
        ('Rechazada', 'Rechazada'),
    )
    vacante = models.ForeignKey(Vacante, on_delete=models.CASCADE, related_name='postulaciones')
    egresado = models.ForeignKey('profiles.Egresado', on_delete=models.CASCADE, related_name='postulaciones')
    evento = models.ForeignKey(
        'events.Evento',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='postulaciones',
        verbose_name="Evento de Origen",
    )
    registrada_manual_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='postulaciones_registradas_manualmente',
        verbose_name="Registrada Manualmente Por",
    )
    fecha_postulacion = models.DateTimeField(auto_now_add=True)
    estado = models.CharField(max_length=20, choices=ESTADOS_POSTULACION, default='revision_uth')
    notas_uth = models.TextField(blank=True, null=True, verbose_name="Observaciones de revisión UTH")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['vacante', 'egresado'], name='unique_postulacion')
        ]
    
    def __str__(self):
        return f"Postulación de {self.egresado} a la vacante {self.vacante}"

class Colocacion(models.Model):
    egresado = models.ForeignKey('profiles.Egresado', on_delete=models.PROTECT, related_name='colocaciones')
    vacante = models.ForeignKey(Vacante, on_delete=models.SET_NULL, null=True, blank=True, related_name='colocados')
    
    # Referencia perezosa 'events.Evento' que evita el import circular
    evento = models.ForeignKey('events.Evento', on_delete=models.SET_NULL, null=True, blank=True, related_name='colocados')
    
    fecha_colocacion = models.DateField(auto_now_add=True, verbose_name="Fecha de Colocación")
    observaciones = models.TextField(blank=True, null=True, verbose_name="Comentarios adicionales")
    registrado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='colocaciones_registradas')

    class Meta:
        verbose_name = "Colocación de Egresado"
        verbose_name_plural = "Colocaciones de Egresados"
        unique_together = ['egresado', 'vacante']

    # actualizar bandera 'colocado' y desactivar acceso de cuenta al agregar registro de colocación
    def save(self, *args, **kwargs):
        es_nueva = self._state.adding
        super().save(*args, **kwargs)
        if es_nueva or not self.egresado.colocado:
            ahora = timezone.now()
            self.egresado.colocado = True
            self.egresado.activo_bolsa = False
            self.egresado.motivo_inactividad = 'colocado'
            self.egresado.save(update_fields=['colocado', 'activo_bolsa', 'motivo_inactividad'])
            if self.egresado.user_id and self.egresado.user:
                self.egresado.user.is_active = False
                self.egresado.user.deactivated_at = ahora
                self.egresado.user.save(update_fields=['is_active', 'deactivated_at'])

    def __str__(self):
        puesto = self.vacante.titulo if self.vacante else "Puesto Externo"
        return f"{self.egresado} colocado en: {puesto}"