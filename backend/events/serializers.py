from rest_framework import serializers
from .models import Evento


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
