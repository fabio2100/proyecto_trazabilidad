'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import InformeFinalizado from '@/components/InformeFinalizado';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

interface DiagnosisData {
  id: string;
  patientId: string;
  patientNombre: string | null;
  patientApellido: string | null;
  patientEmail: string | null;
  patientTelefono: string | null;
  patientFechaNacimiento: string | null;
  creatorName: string | null;
  diagnosis: string | null;
  notas: string | null;
  material: string | null;
  profesionalSolicitante: string | null;
  biopsasPrevias: boolean;
  createdAt: string;
  notasTecnicoId: string | null;
  notasTecnicoCuerpo: string | null;
  notasTecnicoImagenes: string[];
  informeId: string | null;
  informeCuerpo: string | null;
  informeMicroscopia: string | null;
  informeMacroscopia: string | null;
  pedidoMedicoUrl: string | null;
  informeEstado: 'BORRADOR' | 'FINALIZADO' | null;
}

export default function InformesByDiagnosisPage() {
  const diagnosisId = useParams<{ diagnosisId: string }>().diagnosisId || '';
  const { isAuthenticated, isAuthLoading, perfilId } = useAuth();
  const router = useRouter();
  
  // Perfiles: 2 = tecnico, 3 = medico, 1 = administrativo, 4 = superusuario
  const hasPermission = perfilId === 3 || perfilId === 4;

  const [informe, setInforme] = useState('');
  const [microscopia, setMicroscopia] = useState('');
  const [macroscopia, setMacroscopia] = useState('');
  const [savingInforme, setSavingInforme] = useState(false);
  const [diagnosisData, setDiagnosisData] = useState<DiagnosisData | null>(null);
  const [diagnosisError, setDiagnosisError] = useState<string | null>(null);
  const [loadingDiagnosis, setLoadingDiagnosis] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  // Tras guardar se vuelve al listado; se cancela si el usuario sale antes
  useEffect(() => {
    if (!redirecting) return;

    const timeoutId = window.setTimeout(() => router.push('/pacientes'), 2000);
    return () => window.clearTimeout(timeoutId);
  }, [redirecting, router]);

  useEffect(() => {
    if (!isAuthenticated || !diagnosisId) return;

    setLoadingDiagnosis(true);
    fetch(`/api/getDiagnosis?id=${encodeURIComponent(diagnosisId)}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.ok) {
          setDiagnosisData(json.data);
          if (json.data.informeCuerpo) {
            setInforme(json.data.informeCuerpo);
          }
          if (json.data.informeMicroscopia) {
            setMicroscopia(json.data.informeMicroscopia);
          }
          setMacroscopia(json.data.informeMacroscopia ?? '');
        } else {
          setDiagnosisError(json.message ?? 'Estudio no encontrado');
        }
      })
      .catch(() => setDiagnosisError('Error al obtener el estudio.'))
      .finally(() => setLoadingDiagnosis(false));
  }, [isAuthenticated, diagnosisId]);

  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !diagnosisId) return;

    if (perfilId === 1) {
      return;
    }

    if (perfilId === 2) {
      router.replace(`/notas-tecnico/${encodeURIComponent(diagnosisId)}`);
    }
  }, [isAuthLoading, isAuthenticated, perfilId, diagnosisId, router]);

  if (isAuthLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!isAuthenticated || !diagnosisId) {
    return (
      <Container maxWidth="sm" sx={{ mt: 6 }}>
        <Alert severity="error">Acceso denegado</Alert>
      </Container>
    );
  }

  // Con el informe finalizado, solo el superadministrador (perfil 4) accede al formulario
  if (perfilId !== 4) {
    if (!diagnosisData && !diagnosisError) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
          <CircularProgress />
        </Box>
      );
    }

    if (diagnosisData?.informeEstado === 'FINALIZADO') {
      return <InformeFinalizado diagnosisId={diagnosisId} />;
    }
  }

  if (perfilId === 1) {
    return (
      <Container maxWidth="sm" sx={{ mt: 6 }}>
        <Alert severity="error">No tiene permisos para realizar esta acción.</Alert>
        <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="contained" onClick={() => router.push('/dashboard')}>
            Ir a inicio
          </Button>
        </Box>
      </Container>
    );
  }

  if (perfilId === 2) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!hasPermission) {
    return (
      <Container maxWidth="sm" sx={{ mt: 6 }}>
        <Alert severity="error">No tiene permisos para realizar esta acción.</Alert>
        <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="contained" onClick={() => router.push('/dashboard')}>
            Ir a inicio
          </Button>
        </Box>
      </Container>
    );
  }

  if (!loadingDiagnosis && diagnosisError) {
    return (
      <Container maxWidth="sm" sx={{ mt: 6 }}>
        <Alert severity="error">{diagnosisError}</Alert>
      </Container>
    );
  }

  const handleGuardar = async (borrador: boolean) => {
    const diagnosticoValue = informe.trim();
    const microscopiaValue = microscopia.trim();
    const macroscopiaValue = macroscopia.trim();
    setSaveMessage(null);
    setSaveError(false);

    if (borrador && !diagnosticoValue && !microscopiaValue && !macroscopiaValue) {
      setSaveError(true);
      setSaveMessage('Debe completar al menos un campo para guardar el borrador.');
      return;
    }

    if (!borrador && !diagnosticoValue) {
      setSaveError(true);
      setSaveMessage('Debe ingresar un diagnóstico antes de guardar.');
      return;
    }

    try {
      setSavingInforme(true);
      const response = await fetch('/api/guardarInforme', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          diagnosisId,
          diagnostico: diagnosticoValue,
          microscopia: microscopiaValue,
          macroscopia: macroscopiaValue,
          borrador,
        }),
      });

      const data = await response.json();

      if (data.ok) {
        setSaveError(false);
        setSaveMessage(data.message ?? 'Diagnóstico guardado correctamente.');
        setRedirecting(true);
      } else {
        setSaveError(true);
        setSaveMessage(data.message ?? 'No se pudo guardar el diagnóstico.');
      }
    } catch {
      setSaveError(true);
      setSaveMessage('Error de red al guardar el diagnóstico.');
    } finally {
      setSavingInforme(false);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Paper elevation={3} sx={{ p: { xs: 2, sm: 4 }, borderRadius: 2 }}>
        <Stack spacing={3}>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <IconButton onClick={() => router.push('/pacientes')} size="small" aria-label="Volver a pacientes">
                <ArrowBackIcon />
              </IconButton>
              <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
                Carga de Diagnóstico
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              ID del estudio: {diagnosisId}
            </Typography>
          </Box>

          <Divider />

          {loadingDiagnosis && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={20} />
              <Typography variant="body2">Cargando datos del estudio...</Typography>
            </Box>
          )}

          {diagnosisData && (
            <Paper variant="outlined" sx={{ p: 2, backgroundColor: 'background.default' }}>
              <Stack spacing={1}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Datos del paciente
                </Typography>
                <Typography variant="body2"><strong>DNI:</strong> {diagnosisData.patientId}</Typography>
                <Typography variant="body2"><strong>Nombre:</strong> {diagnosisData.patientNombre ?? 'No disponible'}</Typography>
                <Typography variant="body2"><strong>Apellido:</strong> {diagnosisData.patientApellido ?? 'No disponible'}</Typography>
                <Typography variant="body2"><strong>Email:</strong> {diagnosisData.patientEmail ?? 'No disponible'}</Typography>
                <Typography variant="body2"><strong>Teléfono:</strong> {diagnosisData.patientTelefono ?? 'No disponible'}</Typography>
                <Typography variant="body2"><strong>Fecha de nacimiento:</strong> {diagnosisData.patientFechaNacimiento ? new Date(diagnosisData.patientFechaNacimiento).toLocaleDateString('es-AR') : 'No disponible'}</Typography>
              </Stack>
            </Paper>
          )}

          {diagnosisData && (
            <Paper variant="outlined" sx={{ p: 2, backgroundColor: 'background.default' }}>
              <Stack spacing={1}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Datos del estudio
                </Typography>
                <Typography variant="body2"><strong>Estudio:</strong> {diagnosisData.diagnosis}</Typography>
                <Typography variant="body2"><strong>Material:</strong> {diagnosisData.material}</Typography>
                <Typography variant="body2"><strong>Profesional solicitante:</strong> {diagnosisData.profesionalSolicitante}</Typography>
                {diagnosisData.notas && (
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}><strong>Notas:</strong> {diagnosisData.notas}</Typography>
                )}
                <Typography variant="body2"><strong>Creado por:</strong> {diagnosisData.creatorName ?? 'No disponible'}</Typography>
                <Typography variant="body2"><strong>Biopsias previas:</strong> {diagnosisData.biopsasPrevias ? 'Sí' : 'No'}</Typography>
                <Typography variant="body2"><strong>Fecha:</strong> {new Date(diagnosisData.createdAt).toLocaleString()}</Typography>
              </Stack>
            </Paper>
          )}

                    {diagnosisData?.pedidoMedicoUrl && (
            <Paper variant="outlined" sx={{ p: 2, backgroundColor: 'background.default' }}>
              <Stack spacing={1}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Pedido médico
                </Typography>
                <Button
                  variant="outlined"
                  component="a"
                  href={diagnosisData.pedidoMedicoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ver pedido médico
                </Button>
              </Stack>
            </Paper>
          )}


          {diagnosisData && (
            <Paper variant="outlined" sx={{ p: 2, backgroundColor: 'background.default' }}>
              <Stack spacing={1}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Notas del técnico
                </Typography>
                {diagnosisData.notasTecnicoId ? (
                  <>
                    <Typography variant="body2"><strong>ID nota:</strong> {diagnosisData.notasTecnicoId}</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                      <strong>Contenido:</strong> {diagnosisData.notasTecnicoCuerpo ?? 'Sin contenido'}
                    </Typography>
                    <Typography variant="body2"><strong>Imágenes:</strong></Typography>
                    {diagnosisData.notasTecnicoImagenes && diagnosisData.notasTecnicoImagenes.length > 0 ? (
                      <Stack spacing={1.5}>
                        {diagnosisData.notasTecnicoImagenes.map((imageUrl, index) => (
                          <Paper key={`${imageUrl}-${index}`} variant="outlined" sx={{ p: 1.5 }}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }}>
                              <Box
                                component="img"
                                src={imageUrl}
                                alt={`Imagen técnica ${index + 1}`}
                                sx={{ width: { xs: '100%', sm: 160 }, height: { xs: 'auto', sm: 110 }, objectFit: 'cover', borderRadius: 1 }}
                              />
                              <Typography
                                component="a"
                                href={imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="caption"
                                sx={{ wordBreak: 'break-all' }}
                              >
                                {imageUrl}
                              </Typography>
                            </Stack>
                          </Paper>
                        ))}
                      </Stack>
                    ) : (
                      <Typography variant="body2">Sin imágenes registradas.</Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="body2">Sin notas del técnico registradas.</Typography>
                )}
              </Stack>
            </Paper>
          )}


          {perfilId === 3 || perfilId === 4 ? (
            <>
              <TextField
                id="macroscopia"
                label="Macroscopia"
                multiline
                minRows={6}
                value={macroscopia}
                onChange={(e) => setMacroscopia(e.target.value)}
                placeholder="Escriba aquí la macroscopía..."
                fullWidth
              />

              <TextField
                id="microscopia"
                label="Microscopía"
                multiline
                minRows={6}
                value={microscopia}
                onChange={(e) => setMicroscopia(e.target.value)}
                placeholder="Escriba aquí la microscopía..."
                fullWidth
              />

              <TextField
                id="informe"
                label="Diagnóstico"
                multiline
                minRows={8}
                value={informe}
                onChange={(e) => setInforme(e.target.value)}
                placeholder="Escriba aquí el diagnóstico..."
                fullWidth
              />
            </>
          ) : null}

          {saveMessage && (
            <Alert severity={saveError ? 'error' : 'success'}>
              {saveMessage}
            </Alert>
          )}

          {perfilId === 3 || perfilId === 4 ? (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 2 }}>
              <Button
                onClick={() => void handleGuardar(true)}
                variant="outlined"
                size="large"
                disabled={savingInforme || redirecting}
              >
                Guardar borrador
              </Button>
              <Button
                onClick={() => void handleGuardar(false)}
                variant="contained"
                size="large"
                disabled={savingInforme || redirecting}
              >
                {savingInforme ? 'Guardando...' : 'Guardar finalizado (No se puede editar)'}
              </Button>
            </Box>
          ) : null}
        </Stack>
      </Paper>
    </Container>
  );
}