'use client';

import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';

export default function PerfilPage() {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [puedeFirmar, setPuedeFirmar] = useState(false);
  const [firma, setFirma] = useState<string | null>(null);
  // Firma elegida en el diálogo, pendiente de confirmar con "Guardar cambios".
  const [firmaNueva, setFirmaNueva] = useState<File | null>(null);
  const [firmaEnDialogo, setFirmaEnDialogo] = useState<File | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [vistaPreviaDialogo, setVistaPreviaDialogo] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/firma', { credentials: 'include' })
      .then((res) => res.json())
      .then((data: { ok: boolean; firma?: string | null; puedeFirmar?: boolean }) => {
        if (!data.ok) return;
        setPuedeFirmar(Boolean(data.puedeFirmar));
        setFirma(data.firma ?? null);
      })
      .catch(() => setError('No se pudo consultar la firma.'));
  }, []);

  useEffect(() => {
    if (!firmaNueva) {
      setVistaPrevia(null);
      return;
    }
    const url = URL.createObjectURL(firmaNueva);
    setVistaPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [firmaNueva]);

  useEffect(() => {
    if (!firmaEnDialogo) {
      setVistaPreviaDialogo(null);
      return;
    }
    const url = URL.createObjectURL(firmaEnDialogo);
    setVistaPreviaDialogo(url);
    return () => URL.revokeObjectURL(url);
  }, [firmaEnDialogo]);

  const handleElegirFirma = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    setSuccess(null);
    setFirmaEnDialogo(file);
  };

  const cerrarDialogo = () => {
    setDialogoAbierto(false);
    setFirmaEnDialogo(null);
  };

  const firmaVisible = vistaPrevia ?? firma;

  const passwordMismatch = password.length > 0 && confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    setError(null);

    if (password && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (password && password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (!name.trim() && !password && !firmaNueva) {
      setError('Debe completar al menos un campo para actualizar.');
      return;
    }

    const body: { name?: string; password?: string } = {};
    if (name.trim()) body.name = name.trim();
    if (password) body.password = password;

    setLoading(true);
    try {
      if (firmaNueva) {
        const formData = new FormData();
        formData.append('file', firmaNueva);

        const firmaRes = await fetch('/api/firma', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });
        const firmaData = (await firmaRes.json()) as { ok: boolean; firma?: string; message?: string };

        if (!firmaRes.ok || !firmaData.ok || !firmaData.firma) {
          setError(firmaData.message ?? 'No se pudo guardar la firma.');
          return;
        }

        setFirma(firmaData.firma);
        setFirmaNueva(null);
      }

      // Si solo se cambió la firma, no hay nombre ni contraseña para enviar.
      if (!body.name && !body.password) {
        setSuccess('Datos actualizados correctamente.');
        return;
      }

      const res = await fetch('/api/updateUser', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      const data = (await res.json()) as { success: boolean; message: string };

      if (!res.ok || !data.success) {
        setError(data.message ?? 'Error al actualizar el usuario.');
        return;
      }

      setSuccess('Datos actualizados correctamente.');
      setName('');
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError('Error de conexión. Intente nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 480, mx: 'auto', mt: 4, px: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
        <AccountCircleIcon color="primary" sx={{ fontSize: 32 }} />
        <Typography variant="h5" fontWeight={600}>
          Mi Cuenta
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Modifica tus datos. Completa solo los campos que deseas cambiar.
      </Typography>

      <Divider sx={{ mb: 3 }} />

      <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <TextField
          label="Nuevo nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
          fullWidth
          autoComplete="name"
          inputProps={{ maxLength: 100 }}
        />

        <TextField
          label="Nueva contraseña"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          fullWidth
          autoComplete="new-password"
          inputProps={{ minLength: 6 }}
        />

        <TextField
          label="Confirmar contraseña"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          fullWidth
          autoComplete="new-password"
          error={passwordMismatch}
          helperText={passwordMismatch ? 'Las contraseñas no coinciden.' : ''}
        />

        {puedeFirmar && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'flex-start' }}>
            <Typography variant="subtitle2">Firma</Typography>
            {firmaVisible ? (
              <Box
                component="img"
                src={firmaVisible}
                alt="Firma"
                sx={{ width: '100%', maxWidth: 400, aspectRatio: '4 / 1', objectFit: 'contain', bgcolor: '#fff', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
              />
            ) : (
              <Typography variant="body2" color="text.secondary">Sin firma subida</Typography>
            )}
            {firmaNueva && (
              <Typography variant="caption" color="warning.main">
                Presiona &quot;Guardar cambios&quot; para confirmar la firma.
              </Typography>
            )}
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button type="button" variant="outlined" disabled={loading} onClick={() => setDialogoAbierto(true)}>
                {firma ? 'Cambiar firma' : 'Subir firma'}
              </Button>
              {firmaNueva && (
                <Button type="button" color="secondary" disabled={loading} onClick={() => setFirmaNueva(null)}>
                  Descartar
                </Button>
              )}
            </Box>
          </Box>
        )}

        {error && <Alert severity="error">{error}</Alert>}
        {success && <Alert severity="success">{success}</Alert>}

        <Button
          type="submit"
          variant="contained"
          disabled={loading || passwordMismatch}
          sx={{ alignSelf: 'flex-start', px: 4 }}
        >
          {loading ? 'Guardando...' : 'Guardar cambios'}
        </Button>
      </Box>

      <Dialog open={dialogoAbierto} onClose={cerrarDialogo} fullWidth maxWidth="xs">
        <DialogTitle>{firma ? 'Cambiar firma' : 'Subir firma'}</DialogTitle>
        <DialogContent>
          <Button variant="outlined" component="label">
            Seleccionar imagen
            <input type="file" hidden accept=".jpg,.jpeg,.png,.webp" onChange={handleElegirFirma} />
          </Button>
          <Typography variant="caption" display="block" sx={{ mt: 1 }}>
            JPG, PNG o WEBP de hasta 4MB. Se ajustará a 400 x 100 px.
          </Typography>
          {vistaPreviaDialogo && (
            <Box
              component="img"
              src={vistaPreviaDialogo}
              alt="Vista previa de la firma"
              sx={{ mt: 2, width: '100%', aspectRatio: '4 / 1', objectFit: 'contain', bgcolor: '#fff', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={cerrarDialogo}>Cancelar</Button>
          <Button
            variant="contained"
            disabled={!firmaEnDialogo}
            onClick={() => {
              setFirmaNueva(firmaEnDialogo);
              cerrarDialogo();
            }}
          >
            Aceptar
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
