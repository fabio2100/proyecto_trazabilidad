'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  Alert,
  Container,
  Typography,
  Box,
  Paper,
  TextField,
  Button,
} from '@mui/material';
import { useAuth } from '@/hooks/useAuth';

function LoginContent() {
  const { isAuthenticated, isAuthLoading, login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const requestedRedirectTo = searchParams.get('redirectTo');

  const redirectTo =
    requestedRedirectTo &&
    requestedRedirectTo.startsWith('/') &&
    !requestedRedirectTo.startsWith('//')
      ? requestedRedirectTo
      : '/dashboard';

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated) {
      router.replace(redirectTo);
    }
  }, [isAuthenticated, isAuthLoading, redirectTo, router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });

      const data = await res.json() as { ok: boolean; message?: string; token?: string };

      if (!res.ok || !data.ok || !data.token) {
        setErrorMessage(data.message ?? 'Credenciales incorrectas.');
        return;
      }

      login(data.token);
      // La redirección ocurre automáticamente via useEffect cuando isAuthenticated cambia
    } catch {
      setErrorMessage('Error de conexión. Intente nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading) {
    return null;
  }

  return (
    <Container maxWidth="sm">
      <Box sx={{ my: 8, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Paper elevation={3} sx={{ p: 4, width: '100%' }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              mb: 1,
            }}
          >
            <Typography variant="h4" component="h1">
              Acceso al Sistema
            </Typography>
            <Image
              src="/logo_microscopia.svg"
              alt="Microscopia - Óptica y Electrónica"
              width={1373}
              height={1146}
              style={{ width: 72, height: '72px', objectFit: 'contain' }}
              priority
            />
          </Box>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
            Ingrese sus credenciales para continuar.
          </Typography>

          <Box component="form" onSubmit={handleSubmit} noValidate>
            {errorMessage && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {errorMessage}
              </Alert>
            )}
            <TextField
              fullWidth
              label="Email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              margin="normal"
              disabled={isSubmitting}
            />

            <TextField
              fullWidth
              label="Contraseña"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña"
              margin="normal"
              disabled={isSubmitting}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              color="primary"
              disabled={isSubmitting || !email || !password}
              sx={{ mt: 3 }}
            >
              {isSubmitting ? 'Ingresando...' : 'Ingresar'}
            </Button>


          </Box>
        </Paper>
      </Box>
    </Container>
  );
}

export default function Login() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
