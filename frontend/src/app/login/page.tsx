'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getRoleRedirectPath } from '@/lib/auth';
import { solicitarResetPassword } from '@/lib/api';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
} from 'lucide-react';
import {
  Container,
  Card,
  Field,
  Input,
  Checkbox,
  Button,
  Modal,
  Alert,
  PageLoader,
} from '@/components/ui';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('redirect');

  const { login, user, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginNotice, setLoginNotice] = useState<{
    message: string;
    titulo?: string;
    motivoInactividad?: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal de recuperación de contraseña (soporta apertura directa con ?recuperar=1)
  const [showResetModal, setShowResetModal] = useState(
    () => searchParams.get('recuperar') === '1',
  );
  const [resetEmail, setResetEmail] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);

  const closeResetModal = () => {
    setShowResetModal(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('recuperar')) {
        url.searchParams.delete('recuperar');
        const nextQuery = url.searchParams.toString();
        window.history.replaceState(
          null,
          '',
          `${url.pathname}${nextQuery ? `?${nextQuery}` : ''}${url.hash}`,
        );
      }
    }
  };

  React.useEffect(() => {
    if (isAuthenticated && user) {
      const destination = getRoleRedirectPath(user.rol, returnUrl);
      router.push(destination);
    }
  }, [isAuthenticated, user, returnUrl, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginNotice(null);

    if (!email || !password) {
      setLoginNotice({ message: 'Por favor ingresa tu correo y contraseña.' });
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await login({ email: email.trim(), password });

      if (result.success && result.user) {
        const dest = getRoleRedirectPath(result.user.rol, returnUrl);
        router.push(dest);
      } else {
        setLoginNotice({
          message: result.error || 'Credenciales incorrectas o cuenta inactiva.',
          titulo: result.titulo,
          motivoInactividad: result.motivoInactividad,
        });
      }
    } catch {
      setLoginNotice({ message: 'Error de conexión con el servidor de autenticación.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    if (!resetEmail.trim()) {
      setResetError('Ingresa tu correo electrónico registrado.');
      return;
    }
    setIsResetting(true);
    try {
      const result = await solicitarResetPassword(resetEmail.trim());
      if (result.success) {
        setResetSuccess(true);
      } else {
        setResetError(result.error || 'No fue posible procesar la solicitud.');
      }
    } catch (err: unknown) {
      const message =
        typeof err === 'object' &&
        err !== null &&
        'message' in err &&
        typeof (err as { message?: unknown }).message === 'string' &&
        (err as { message: string }).message
          ? (err as { message: string }).message
          : 'No fue posible procesar la solicitud.';
      setResetError(message);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="py-8 sm:py-10">
      <Container size="reading">
        <div className="max-w-md mx-auto space-y-5">
          {/* Cabecera institucional (el logotipo oficial ya está visible en la topbar) */}
          <div className="text-center space-y-2">
            <h1 className="text-display-md text-ink font-semibold">Iniciar Sesión</h1>
            <p className="text-caption text-ink-64">
              Acceso unificado para Egresados, Empresas y Personal UTH.
            </p>
          </div>

          {/* Tarjeta del Formulario */}
          <Card padded className="space-y-6 bg-canvas">
            {loginNotice && (
              loginNotice.motivoInactividad === 'colocado' ? (
                <Alert
                  tone="success"
                  title={loginNotice.titulo || '¡Felicitaciones por tu contratación laboral!'}
                >
                  <div className="space-y-2">
                    <p>{loginNotice.message}</p>
                    <p className="text-fine">
                      Contacto directo:{' '}
                      <a
                        href="mailto:bolsadetrabajo@uth.edu.mx"
                        className="font-semibold underline"
                      >
                        bolsadetrabajo@uth.edu.mx
                      </a>
                    </p>
                  </div>
                </Alert>
              ) : loginNotice.motivoInactividad ? (
                <Alert
                  tone="warning"
                  title={loginNotice.titulo || 'Cuenta inactiva'}
                >
                  <div className="space-y-2">
                    <p>{loginNotice.message}</p>
                    <p className="text-fine">
                      Contacto directo:{' '}
                      <a
                        href="mailto:bolsadetrabajo@uth.edu.mx"
                        className="font-semibold underline"
                      >
                        bolsadetrabajo@uth.edu.mx
                      </a>
                    </p>
                  </div>
                </Alert>
              ) : (
                <Alert tone="danger" title="Error de autenticación">
                  {loginNotice.message}
                </Alert>
              )
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <Field label="Correo Electrónico" required>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ej. usuario@uth.edu.mx o contacto@empresa.com"
                  leading={<Mail className="size-4" />}
                />
              </Field>

              <Field
                label="Contraseña"
                required
                labelAction={
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email);
                      setResetError(null);
                      setResetSuccess(false);
                      setShowResetModal(true);
                    }}
                    className="text-fine text-primary hover:underline font-normal cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                }
              >
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    leading={<Lock className="size-4" />}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="press absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-64 hover:text-ink focus:outline-none"
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>

              <div className="pt-1">
                <Checkbox
                  label="Recordar mi sesión en este dispositivo"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  loading={isSubmitting}
                  iconRight={<ArrowRight className="size-4" />}
                >
                  Acceder al Portal
                </Button>
              </div>
            </form>

            <div className="pt-4 border-t border-divider text-center text-caption text-ink-64">
              <span>¿No tienes una cuenta? </span>
              <Link href="/registro" className="text-primary font-semibold hover:underline">
                Crear una cuenta
              </Link>
            </div>
          </Card>
        </div>
      </Container>

      {/* Modal de Recuperación de Contraseña */}
      <Modal
        open={showResetModal}
        onClose={closeResetModal}
        title="Recuperar Contraseña"
        description="Ingresa tu correo electrónico registrado y te enviaremos las instrucciones de restablecimiento."
        footer={
          resetSuccess ? (
            <Button variant="primary" size="sm" onClick={closeResetModal}>
              Entendido
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={closeResetModal}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={isResetting}
                onClick={handleResetPassword}
              >
                Enviar Instrucciones
              </Button>
            </div>
          )
        }
      >
        {resetSuccess ? (
          <Alert tone="success" title="Correo enviado">
            Revisa tu bandeja de entrada en <strong>{resetEmail}</strong> para completar el cambio de contraseña.
          </Alert>
        ) : (
          <div className="space-y-4">
            {resetError && <Alert tone="danger">{resetError}</Alert>}
            <Field
              label="Correo Electrónico Registrado"
              required
              hint="Solo cuentas activas. Si te registraste recientemente, activa tu cuenta desde el enlace que enviamos a tu correo."
            >
              <Input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="tu.correo@uth.edu.mx"
                leading={<Mail className="size-4" />}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoader label="Cargando acceso…" />}>
      <LoginFormContent />
    </Suspense>
  );
}
