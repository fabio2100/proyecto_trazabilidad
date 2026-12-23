'use client';

import { useCallback, useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Box,
  CircularProgress,
  Container,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
  TableSortLabel,
  InputAdornment,
  TablePagination,
  IconButton,
  Tooltip,
} from '@mui/material';
import { getDiagnoses, deleteDiagnosisReal } from '@/services/diagnosisService';
import { Diagnosis } from '@/services/diagnosisService';
import { useAuth } from '@/hooks/useAuth';
import SearchIcon from '@mui/icons-material/Search';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import EditNoteIcon from '@mui/icons-material/EditNote';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';

export default function DiagnosesPage() {
  const PAGE_FETCH_SIZE = 25;
  const { perfilId } = useAuth();
  const hasInformePermission = perfilId === 3 || perfilId === 4;
  // Con el informe finalizado, solo el superadministrador (perfil 4) puede editar informe y notas
  const canEditInformeFinalizado = perfilId === 4;
  const hasNotasTecnicoPermission = perfilId === 2 || perfilId === 4;
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [diagnosisIdDeleting, setDiagnosisIdDeleting] = useState<string | null>(null);
  const [etiquetaLoadingId, setEtiquetaLoadingId] = useState<string | null>(null);

  // Estado para diálogo de confirmación de eliminación
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Estados para ordenación y búsqueda
  type SortProperty = keyof Diagnosis | 'paciente' | 'fecha';

  const [orderBy, setOrderBy] = useState<SortProperty>('fecha');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const handleRequestSort = (property: SortProperty) => {
    const isAsc = orderBy === property && order === 'asc';
    setOrder(isAsc ? 'desc' : 'asc');
    setOrderBy(property);
  };

  const renderAvailabilityIcon = (available: boolean) => (
    available ? <CheckCircleIcon color="success" fontSize="small" /> : <CancelIcon color="error" fontSize="small" />
  );

  const renderInformeIcon = ({ hasInforme, hasBorrador }: Diagnosis) => {
    const label = hasInforme ? 'Finalizado' : hasBorrador ? 'Borrador' : 'Sin realizar';

    return (
      <Tooltip title={label}>
        <Box component="span" aria-label={label} sx={{ display: 'inline-flex' }}>
          {!hasInforme && hasBorrador
            ? <EditNoteIcon color="warning" fontSize="small" />
            : renderAvailabilityIcon(hasInforme)}
        </Box>
      </Tooltip>
    );
  };

  const loadDiagnoses = useCallback(async (append: boolean, offsetOverride = 0, searchOverride = '') => {
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
    }
    setErrorMessage('');

    try {
      const result = await getDiagnoses({
        limit: PAGE_FETCH_SIZE,
        offset: append ? offsetOverride : 0,
        search: searchOverride,
      });

      setDiagnoses((prev) => (append ? [...prev, ...result.data] : result.data));
      setHasMore(result.hasMore);
    } catch {
      setErrorMessage('No se pudieron cargar los diagnósticos. Intente nuevamente.');
    } finally {
      if (append) {
        setIsLoadingMore(false);
      } else {
        setIsLoading(false);
      }
    }
  }, []);


  /**
   * Devuelve la fecha que debe representar al diagnóstico:
   * - estudio previo: fecha histórica ingresada por el usuario;
   * - estudio nuevo: fecha real de creación del registro.
   */
  const getDiagnosisDisplayDate = (diagnosis: Diagnosis): string => {
    if (diagnosis.biopsasPrevias && diagnosis.estudioPrevioFecha) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        diagnosis.estudioPrevioFecha,
      );

      if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
      }
    }

    const createdAt = new Date(diagnosis.created_at);

    if (Number.isNaN(createdAt.getTime())) {
      return 'Fecha no disponible';
    }

    return createdAt.toLocaleDateString('es-AR');
  };

  /**
   * Devuelve un valor numérico estable para ordenar por la fecha mostrada.
   * Las fechas YYYY-MM-DD se interpretan como fechas calendario y no como UTC
   * local, evitando desplazamientos de un día en el navegador.
   */
  const getDiagnosisDateSortValue = (diagnosis: Diagnosis): number => {
    if (diagnosis.biopsasPrevias && diagnosis.estudioPrevioFecha) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        diagnosis.estudioPrevioFecha,
      );

      if (match) {
        return Date.UTC(
          Number(match[1]),
          Number(match[2]) - 1,
          Number(match[3]),
        );
      }
    }

    const createdAtTimestamp = new Date(diagnosis.created_at).getTime();
    return Number.isNaN(createdAtTimestamp) ? 0 : createdAtTimestamp;
  };

  const filteredDiagnoses = diagnoses;

  const sortedDiagnoses = useMemo(() => {
    return [...filteredDiagnoses].sort((a, b) => {
      let aVal: string | number | boolean | null | undefined;
      let bVal: string | number | boolean | null | undefined;

      if (orderBy === 'paciente') {
        const aName = `${a.patientApellido || ''}, ${a.patientNombre || ''}`.toLowerCase();
        const bName = `${b.patientApellido || ''}, ${b.patientNombre || ''}`.toLowerCase();
        aVal = aName;
        bVal = bName;
      } else if (orderBy === 'fecha') {
        aVal = getDiagnosisDateSortValue(a);
        bVal = getDiagnosisDateSortValue(b);
      } else if (orderBy === 'hasInforme') {
        // Sin realizar < borrador < finalizado
        aVal = a.hasInforme ? 2 : a.hasBorrador ? 1 : 0;
        bVal = b.hasInforme ? 2 : b.hasBorrador ? 1 : 0;
      } else {
        aVal = a[orderBy];
        bVal = b[orderBy];
        if (typeof aVal === 'string') aVal = aVal.toLowerCase();
        if (typeof bVal === 'string') bVal = bVal.toLowerCase();
      }

      if (aVal === undefined || aVal === null) return order === 'asc' ? 1 : -1;
      if (bVal === undefined || bVal === null) return order === 'asc' ? -1 : 1;

      if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
        if (aVal === bVal) return 0;
        return aVal ? (order === 'asc' ? 1 : -1) : (order === 'asc' ? -1 : 1);
      }

      if (aVal < bVal) {
        return order === 'asc' ? -1 : 1;
      }
      if (aVal > bVal) {
        return order === 'asc' ? 1 : -1;
      }
      return 0;
    });
  }, [filteredDiagnoses, orderBy, order]);

  // Estados para el Dialog de generación de links
  const [isDialogOpen, setIsDialogOpen] = useState<boolean>(false);
  const [selectedDiagnosisForLink, setSelectedDiagnosisForLink] = useState<Diagnosis | null>(null);
  const [isGeneratingLink, setIsGeneratingLink] = useState<boolean>(false);
  const [generatedLinkData, setGeneratedLinkData] = useState<{
    link: string;
    password: string;
    expiresAt: string;
  } | null>(null);
  const [dialogErrorMessage, setDialogErrorMessage] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<string>('');

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    setPage(0);
  }, [debouncedSearchTerm]);

  useEffect(() => {
    void loadDiagnoses(false, 0, debouncedSearchTerm);
  }, [debouncedSearchTerm, loadDiagnoses]);

  const handleDeleteDiagnosis = async (diagnosisId: string) => {
    setErrorMessage('');
    setDiagnosisIdDeleting(diagnosisId);
    setConfirmDeleteId(null);

    try {
      await deleteDiagnosisReal(diagnosisId);
      setDiagnoses((prev) => prev.filter((diagnosis) => diagnosis.id !== diagnosisId));
    } catch {
      setErrorMessage('No se pudo eliminar el diagnóstico. Intente nuevamente.');
    } finally {
      setDiagnosisIdDeleting(null);
    }
  };

  const handleVerEtiqueta = async (diagnosis: Diagnosis) => {
    setEtiquetaLoadingId(diagnosis.id);
    try {
      const qrTargetUrl = `${window.location.origin}/informes?diagnosisId=${encodeURIComponent(diagnosis.id)}`;
      const pdfResponse = await fetch('/api/diagnosisPdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diagnosisId: diagnosis.id,
          sampleCode: diagnosis.sampleCode,
          qrTargetUrl,
          formData: {
            dni: diagnosis.patientId ?? '',
            nombre: diagnosis.patientNombre ?? '',
            apellido: diagnosis.patientApellido ?? '',
            edad: '',
            email: '',
            telefono: '',
            material: diagnosis.material ?? '',
            profesionalSolicitante: diagnosis.profesionalSolicitante ?? '',
            obraSocialFamas: '',
            biopsiasPrevias: diagnosis.biopsasPrevias ? 'Sí' : 'No',
            estudioPrevioFecha: diagnosis.estudioPrevioFecha ?? '',
            diagnostico: diagnosis.diagnosis ?? '',
          },
        }),
      });

      if (!pdfResponse.ok) {
        setErrorMessage('No se pudo generar la etiqueta PDF.');
        return;
      }

      const pdfBlob = await pdfResponse.blob();
      const pdfUrl = URL.createObjectURL(pdfBlob);
      window.open(pdfUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);
    } catch {
      setErrorMessage('Error al generar la etiqueta. Intente nuevamente.');
    } finally {
      setEtiquetaLoadingId(null);
    }
  };

  const handleOpenGenerateLinkDialog = (diagnosis: Diagnosis) => {
    setSelectedDiagnosisForLink(diagnosis);
    setGeneratedLinkData(null);
    setDialogErrorMessage('');
    setCopyFeedback('');
    setIsDialogOpen(true);
  };

  const handleGenerateLink = async () => {
    if (!selectedDiagnosisForLink || !selectedDiagnosisForLink.informeId) {
      setDialogErrorMessage('Error: No hay ID de informe disponible.');
      return;
    }

    setIsGeneratingLink(true);
    setDialogErrorMessage('');
    setCopyFeedback('');

    try {
      const response = await fetch('/api/sharedReports/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ informeId: selectedDiagnosisForLink.informeId }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setDialogErrorMessage(data.message || 'Error al generar el link.');
        setIsGeneratingLink(false);
        return;
      }

      setGeneratedLinkData({
        link: data.link,
        password: data.password,
        expiresAt: data.expiresAt,
      });
    } catch (error) {
      console.error('Error generando link:', error);
      setDialogErrorMessage('Error al generar el link. Intente nuevamente.');
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const handleCopyLink = async () => {
    if (!generatedLinkData) return;

    const formattedExpiresAt = new Date(generatedLinkData.expiresAt).toLocaleString();
    const copyText = `Acceso al informe:\nLink: ${generatedLinkData.link}\nContraseña: ${generatedLinkData.password}\nVálido hasta: ${formattedExpiresAt}`;

    try {
      await navigator.clipboard.writeText(copyText);
      setCopyFeedback('Datos de acceso copiados al portapapeles.');
      setTimeout(() => setCopyFeedback(''), 3000);
    } catch (error) {
      console.error('Error copiando al portapapeles:', error);
      setCopyFeedback('Error al copiar. Intente manualmente.');
    }
  };

  const handleCopyValue = async (value: string, fieldLabel: 'link' | 'contrasena') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback(
        fieldLabel === 'link'
          ? 'Link copiado al portapapeles.'
          : 'Contraseña copiada al portapapeles.',
      );
      setTimeout(() => setCopyFeedback(''), 3000);
    } catch (error) {
      console.error('Error copiando al portapapeles:', error);
      setCopyFeedback('Error al copiar. Intente manualmente.');
    }
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setSelectedDiagnosisForLink(null);
    setGeneratedLinkData(null);
    setDialogErrorMessage('');
    setCopyFeedback('');
  };

  const paginatedDiagnoses = sortedDiagnoses.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage,
  );

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Paper elevation={2} sx={{ p: 3 }}>
        <Typography variant="h2" component="h2" gutterBottom>
          Estudios
        </Typography>

        <TextField
          placeholder="Busque sobre la tabla"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          variant="outlined"
          size="small"
          fullWidth
          sx={{ mb: 3 }}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <SearchIcon color="action" />
              </InputAdornment>
            ),
          }}
        />

        {isLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {!isLoading && errorMessage && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {errorMessage}
          </Alert>
        )}

        {!isLoading && !errorMessage && diagnoses.length === 0 && (
          <Typography variant="body1" sx={{ mt: 2 }}>
            No hay estudios cargados.
          </Typography>
        )}

        {!isLoading && !errorMessage && diagnoses.length > 0 && (
          <Box sx={{ mt: 2, overflow: 'auto', maxHeight: 'calc(100vh - 280px)' }}>
            <Table size="small" stickyHeader aria-label="Listado de diagnósticos">
              <TableHead>
                <TableRow>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'paciente'}
                      direction={orderBy === 'paciente' ? order : 'asc'}
                      onClick={() => handleRequestSort('paciente')}
                    >
                      Paciente
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'patientId'}
                      direction={orderBy === 'patientId' ? order : 'asc'}
                      onClick={() => handleRequestSort('patientId')}
                    >
                      DNI
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Código de muestra</TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'fecha'}
                      direction={orderBy === 'fecha' ? order : 'asc'}
                      onClick={() => handleRequestSort('fecha')}
                    >
                      Fecha
                    </TableSortLabel>
                  </TableCell>
                  <TableCell align="center">CUSFyC</TableCell>
                  <TableCell align="center">Notas del técnico</TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'hasInforme'}
                      direction={orderBy === 'hasInforme' ? order : 'asc'}
                      onClick={() => handleRequestSort('hasInforme')}
                    >
                      Informe
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paginatedDiagnoses.map((diagnosis) => (
                  <TableRow key={diagnosis.id} hover>
                    <TableCell>
                      {diagnosis.patientApellido && diagnosis.patientNombre ? (
                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                          {diagnosis.patientApellido}, {diagnosis.patientNombre}
                        </Typography>
                      ) : (
                        <Typography variant="body2" color="textSecondary">
                          Paciente no disponible
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{diagnosis.patientId}</TableCell>
                    <TableCell>{diagnosis.sampleCode ?? 'Sin asignar'}</TableCell>

                    <TableCell>{getDiagnosisDisplayDate(diagnosis)}</TableCell>
                    <TableCell align="center">{renderAvailabilityIcon(diagnosis.desdecusfic)}</TableCell>
                    <TableCell align="center">{renderAvailabilityIcon(diagnosis.hasNotasTecnico)}</TableCell>
                    <TableCell align="center">{renderInformeIcon(diagnosis)}</TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button
                          component={Link}
                          href={`/pdf/${diagnosis.id}?useDiagnosisId=true`}
                          variant="outlined"
                          size="small"
                        >
                          Ver informe
                        </Button>

                        {hasInformePermission && (!diagnosis.hasInforme || canEditInformeFinalizado) && (
                          <Button
                            component={Link}
                            href={`/informes/${diagnosis.id}`}
                            variant="outlined"
                            size="small"
                          >
                            {diagnosis.hasInforme && diagnosis.informeId ? 'Editar informe' : 'Informar'}
                          </Button>
                        )}
                        {hasNotasTecnicoPermission && (!diagnosis.hasInforme || canEditInformeFinalizado) && (
                          <Button
                            component={Link}
                            href={`/notas-tecnico/${diagnosis.id}`}
                            variant="outlined"
                            size="small"
                          >
                            {diagnosis.hasNotasTecnico ? 'Editar notas del técnico' : 'Agregar notas del técnico'}
                          </Button>
                        )}
                        <Button
                          variant="outlined"
                          size="small"
                          onClick={() => void handleVerEtiqueta(diagnosis)}
                          disabled={etiquetaLoadingId === diagnosis.id}
                        >
                          {etiquetaLoadingId === diagnosis.id ? 'Generando...' : 'Ver etiqueta'}
                        </Button>
                        <Button
                          variant="outlined"
                          size="small"
                          onClick={() => handleOpenGenerateLinkDialog(diagnosis)}
                          disabled={
                            !diagnosis.hasInforme ||
                            !diagnosis.informeId ||
                            (isGeneratingLink && selectedDiagnosisForLink?.id === diagnosis.id)
                          }
                        >
                          {isGeneratingLink && selectedDiagnosisForLink?.id === diagnosis.id
                            ? 'Generando...'
                            : 'Generar link'}
                        </Button>
                        <Button
                          variant="outlined"
                          color="error"
                          size="small"
                          disabled={diagnosisIdDeleting === diagnosis.id}
                          onClick={() => setConfirmDeleteId(diagnosis.id)}
                        >
                          {diagnosisIdDeleting === diagnosis.id ? 'Eliminando...' : 'Eliminar'}
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}

        {!isLoading && !errorMessage && diagnoses.length > 0 && (
          <>
            <TablePagination
              component="div"
              count={sortedDiagnoses.length}
              page={page}
              onPageChange={(_, nextPage) => setPage(nextPage)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(event) => {
                setRowsPerPage(Number(event.target.value));
                setPage(0);
              }}
              rowsPerPageOptions={[10, 25, 50]}
              labelRowsPerPage="Filas por página"
            />
            {hasMore && (
              <Box sx={{ mt: 2, display: 'flex', justifyContent: 'center' }}>
                <Button
                  variant="outlined"
                  onClick={() => void loadDiagnoses(true, diagnoses.length, debouncedSearchTerm)}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? 'Cargando...' : 'Cargar más'}
                </Button>
              </Box>
            )}
          </>
        )}
      </Paper>

      {/* Dialog para generar link temporal protegido */}
      <Dialog open={isDialogOpen} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Link temporal generado</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {dialogErrorMessage && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {dialogErrorMessage}
            </Alert>
          )}

          {copyFeedback && (
            <Alert severity="success" sx={{ mb: 2 }}>
              {copyFeedback}
            </Alert>
          )}

          {isGeneratingLink && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          )}

          {!isGeneratingLink && generatedLinkData && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="Link de acceso"
                value={generatedLinkData.link}
                fullWidth
                multiline
                rows={2}
                variant="outlined"
                InputProps={{
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Copiar link">
                        <IconButton
                          edge="end"
                          aria-label="Copiar link de acceso"
                          onClick={() => void handleCopyValue(generatedLinkData.link, 'link')}
                        >
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />

              <TextField
                label="Contraseña de acceso"
                value={generatedLinkData.password}
                fullWidth
                variant="outlined"
                InputProps={{
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Copiar contraseña">
                        <IconButton
                          edge="end"
                          aria-label="Copiar contraseña de acceso"
                          onClick={() => void handleCopyValue(generatedLinkData.password, 'contrasena')}
                        >
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />

              <TextField
                label="Vencimiento"
                value={new Date(generatedLinkData.expiresAt).toLocaleString()}
                fullWidth
                variant="outlined"
                InputProps={{ readOnly: true }}
              />

              <Typography variant="caption" color="textSecondary">
                Comparte el link y la contraseña con quien desees que acceda al informe.
              </Typography>
            </Box>
          )}

          {!isGeneratingLink && !generatedLinkData && !dialogErrorMessage && (
            <Typography variant="body2" color="textSecondary">
              Haz clic en &quot;Generar&quot; para crear un link temporal protegido.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          {!isGeneratingLink && generatedLinkData && (
            <Button onClick={handleCopyLink} variant="contained" color="primary">
              Copiar datos de acceso
            </Button>
          )}
          {!isGeneratingLink && !generatedLinkData && (
            <Button onClick={handleGenerateLink} variant="contained" color="primary">
              Generar
            </Button>
          )}
          <Button onClick={handleCloseDialog} variant="outlined">
            Cerrar
          </Button>
        </DialogActions>
      </Dialog>

      {/* Diálogo de confirmación de eliminación */}
      <Dialog open={!!confirmDeleteId} onClose={() => setConfirmDeleteId(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Confirmar eliminación</DialogTitle>
        <DialogContent>
          <Typography variant="body1">
            ¿Estás seguro de que deseas eliminar este diagnóstico? Esta acción no se puede deshacer.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDeleteId(null)} variant="outlined">
            Cancelar
          </Button>
          <Button
            onClick={() => confirmDeleteId && void handleDeleteDiagnosis(confirmDeleteId)}
            variant="contained"
            color="error"
          >
            Eliminar
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}