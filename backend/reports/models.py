from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class MetaColocacionMensual(models.Model):
    anio = models.PositiveSmallIntegerField(verbose_name="Año")
    mes = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(12)],
        verbose_name="Mes",
    )
    meta = models.PositiveIntegerField(
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Meta de Colocaciones",
    )

    class Meta:
        verbose_name = "Meta de Colocación Mensual"
        verbose_name_plural = "Metas de Colocación Mensual"
        ordering = ['-anio', 'mes']
        constraints = [
            models.UniqueConstraint(
                fields=['anio', 'mes'],
                name='unique_meta_colocacion_anio_mes',
            ),
            models.CheckConstraint(
                condition=Q(mes__gte=1) & Q(mes__lte=12),
                name='check_meta_colocacion_mes_valido',
            ),
            models.CheckConstraint(
                condition=Q(meta__gte=0),
                name='check_meta_colocacion_meta_no_negativa',
            ),
        ]

    def __str__(self):
        return f"Meta {self.anio}-{self.mes:02d}: {self.meta}"
