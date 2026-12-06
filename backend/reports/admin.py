from django.contrib import admin
from .models import MetaColocacionMensual


@admin.register(MetaColocacionMensual)
class MetaColocacionMensualAdmin(admin.ModelAdmin):
    list_display = ('anio', 'mes', 'meta')
    list_filter = ('anio',)
    ordering = ('-anio', 'mes')
