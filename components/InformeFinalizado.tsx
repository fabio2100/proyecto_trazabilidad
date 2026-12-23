'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Container } from '@mui/material';
import FileDownloadIcon from '@mui/icons-material/FileDownload';

export default function InformeFinalizado({ diagnosisId }: { diagnosisId: string }) {
  const router = useRouter();
  const [isDownloading, setIsDownloading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleDownload = async () => {
    setIsDownloading(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/informePdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diagnosisId }),
      });

      if (!response.ok) {
        setErrorMessage('No se pudo descargar el informe. Intente nuevamente.');
        return;
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `informe_${diagnosisId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setErrorMessage('Error de red al descargar el informe.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Container maxWidth="sm" sx={{ mt: 6 }}>
      <Alert severity="info">El informe se encuentra finalizado</Alert>
      {errorMessage && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {errorMessage}
        </Alert>
      )}
      <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button variant="outlined" onClick={() => router.push('/pacientes')}>
          Volver
        </Button>
        <Button
          variant="contained"
          startIcon={<FileDownloadIcon />}
          onClick={() => void handleDownload()}
          disabled={isDownloading}
        >
          {isDownloading ? 'Descargando...' : 'Descargar informe'}
        </Button>
      </Box>
    </Container>
  );
}
