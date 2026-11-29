from rest_framework import permissions


class IsAdminOrReadOnly(permissions.BasePermission):
    """
    Restringe la consulta de eventos a usuarios autenticados y reserva
    las operaciones de escritura al personal administrativo de la UTH.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.method in permissions.SAFE_METHODS:
            return True

        return bool(
            request.user.rol in ['admin_uth', 'soporte_ti'] or request.user.is_superuser
        )
