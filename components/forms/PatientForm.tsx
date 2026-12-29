'use client';

import { useEffect, useState } from 'react';
import { SelectChangeEvent } from '@mui/material/Select';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Fab,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import Tooltip from '@mui/material/Tooltip';
import EditIcon from '@mui/icons-material/Edit';

import {
  PatientFormData,
  initialPatientFormData,
} from '@/types/patient';

import {
  validateTextField,
  validateAlphanumericField,
  validateDni,
  validateTelefono,
  validateSelect,
} from '@/utils/validations';

import { mapPatientFormDataToCreateDto } from '@/utils/patientMappers';

import {
  getPatientDataByDni,
  getPatientDataByEmail,
  guardarPaciente,
  updatePatient,
} from '@/services/patientService';

const BUSINESS_TIME_ZONE = 'America/Argentina/Buenos_Aires';

type ValidatableFieldName = keyof PatientFormData;

interface FormErrors {
  email?: string;
  apellido?: string;
  nombre?: string;
  material?: string;
  fechaNacimiento?: string;
  dni?: string;
  telefono?: string;
  profesionalSolicitante?: string;
  obraSocialFamas?: string;
  tipoMicroscopia?: string;
  biopsiasPrevias?: string;
  estudioPrevioFecha?: string;
  notas?: string;
  diagnostico?: string;
}

interface FormTouched {
  email?: boolean;
  apellido?: boolean;
  nombre?: boolean;
  material?: boolean;
  fechaNacimiento?: boolean;
  dni?: boolean;
  telefono?: boolean;
  profesionalSolicitante?: boolean;
  obraSocialFamas?: boolean;
  tipoMicroscopia?: boolean;
  biopsiasPrevias?: boolean;
  estudioPrevioFecha?: boolean;
  notas?: boolean;
  diagnostico?: boolean;
}

interface PatientFormProps {
  initialData?: PatientFormData;
  mode?: 'create' | 'edit';
  patientId?: string;
}

/**
 * Obtiene una fecha calendario según la zona horaria de Argentina.
 *
 * Devuelve el valor en formato YYYY-MM-DD, compatible con inputs type="date".
 */
function getArgentinaDateString(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('No se pudo determinar la fecha actual.');
  }

  return `${year}-${month}-${day}`;
}

/**
 * Obtiene el día anterior a la fecha actual de Argentina.
 *
 * Esta fecha se usa como límite máximo del calendario, porque el estudio
 * previo no puede corresponder al día actual ni a una fecha futura.
 */
function getYesterdayArgentinaDateString(): string {
  const todayArgentina = getArgentinaDateString();

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayArgentina);

  if (!match) {
    throw new Error('No se pudo interpretar la fecha actual.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const yesterday = new Date(Date.UTC(year, month - 1, day - 1));

  return [
    yesterday.getUTCFullYear(),
    String(yesterday.getUTCMonth() + 1).padStart(2, '0'),
    String(yesterday.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Comprueba que una cadena YYYY-MM-DD represente una fecha real.
 *
 * Evita aceptar fechas inexistentes como 2026-02-31.
 */
function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsedDate = new Date(Date.UTC(year, month - 1, day));

  return (
    parsedDate.getUTCFullYear() === year &&
    parsedDate.getUTCMonth() === month - 1 &&
    parsedDate.getUTCDate() === day
  );
}

export default function PatientForm({
  initialData,
  mode = 'create',
  patientId,
}: PatientFormProps) {
  const resolvedInitialData =
    mode === 'edit' && initialData
      ? initialData
      : initialPatientFormData;

  const [formData, setFormData] =
    useState<PatientFormData>(resolvedInitialData);

  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<FormTouched>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [patientFound, setPatientFound] = useState<boolean>(false);
  const [patientEditable, setPatientEditable] =
    useState<boolean>(false);
  const [desdeCusfic, setDesdeCusfic] =
    useState<boolean>(false);
  const [pedidoMedicoUrl, setPedidoMedicoUrl] =
    useState<string>('');
  const [uploadingPedidoMedico, setUploadingPedidoMedico] =
    useState<boolean>(false);
  const [removingPedidoMedico, setRemovingPedidoMedico] =
    useState<boolean>(false);

  const isFormLocked = patientFound && !patientEditable;

  /*
   * La fecha máxima que podrá elegirse en el calendario es ayer,
   * calculada según la zona horaria de Argentina.
   */
  const maxPreviousStudyDate =
    getYesterdayArgentinaDateString();

  const maxBirthDate = getArgentinaDateString();

  useEffect(() => {
    setFormData(resolvedInitialData);
    setErrors({});
    setTouched({});
    setSuccessMessage('');
    setErrorMessage('');
    setEmail('');
    setPatientFound(false);
    setPatientEditable(false);
    setDesdeCusfic(false);
    setPedidoMedicoUrl('');
    setUploadingPedidoMedico(false);
    setRemovingPedidoMedico(false);
  }, [resolvedInitialData]);

  const fetchPatientDataByDni = async (
    dni: string,
  ): Promise<void> => {
    try {
      const patientData = await getPatientDataByDni(dni);

      if (!patientData) {
        setPatientFound(false);
        setPatientEditable(false);
        setEmail('');
        return;
      }

      setFormData((prev) => ({
        ...prev,
        dni: patientData.dni ?? dni,
        apellido: patientData.apellido,
        nombre: patientData.nombre,
        telefono: patientData.telefono ?? '',
        fechaNacimiento: patientData.fechaNacimiento,
      }));

      setErrors((prev) => ({
        ...prev,
        apellido: '',
        nombre: '',
        telefono: '',
        fechaNacimiento: '',
      }));

      setEmail(patientData.email);
      setPatientFound(true);
      setPatientEditable(false);
    } catch {
      setPatientFound(false);
      setPatientEditable(false);
      setEmail('');
      setErrorMessage(
        'No se pudieron obtener los datos del paciente por DNI.',
      );
    }
  };

  const fetchPatientDataByEmail = async (
    emailToSearch: string,
  ): Promise<void> => {
    try {
      const patientData =
        await getPatientDataByEmail(emailToSearch);

      if (!patientData) {
        setPatientFound(false);
        setPatientEditable(false);
        return;
      }

      setFormData((prev) => ({
        ...prev,
        dni: patientData.dni ?? prev.dni,
        apellido: patientData.apellido,
        nombre: patientData.nombre,
        telefono: patientData.telefono ?? '',
        fechaNacimiento: patientData.fechaNacimiento,
      }));

      setErrors((prev) => ({
        ...prev,
        dni: '',
        apellido: '',
        nombre: '',
        telefono: '',
        fechaNacimiento: '',
      }));

      setEmail(patientData.email);
      setPatientFound(true);
      setPatientEditable(false);
    } catch {
      setPatientFound(false);
      setPatientEditable(false);
      setErrorMessage(
        'No se pudieron obtener los datos del paciente por email.',
      );
    }
  };

  const validateField = (
    fieldName: ValidatableFieldName,
    value: string,
  ): string => {
    let error = '';

    switch (fieldName) {
      case 'email':
        break;

      case 'apellido':
        error = validateTextField(value, 'Apellido');
        break;

      case 'nombre':
        error = validateTextField(value, 'Nombre');
        break;

      case 'material':
        error = value.trim()
          ? validateAlphanumericField(value, 'Material')
          : '';
        break;

      case 'fechaNacimiento':
        if (!value) {
          error = 'Fecha de Nacimiento es requerido';
        } else if (!isValidCalendarDate(value)) {
          error = 'La fecha de nacimiento no es válida';
        } else if (value > maxBirthDate) {
          error = 'La fecha de nacimiento no puede ser futura';
        }
        break;

      case 'dni':
        error = validateDni(value);
        break;

      case 'telefono':
        error = validateTelefono(value);
        break;

      case 'profesionalSolicitante':
        error = value.trim()
          ? validateTextField(value, 'Profesional Solicitante')
          : '';
        break;

      case 'obraSocialFamas':
        error = value.trim()
          ? validateAlphanumericField(value, 'Obra Social FAMAS')
          : '';
        break;

      case 'tipoMicroscopia':
        error = validateSelect(value, 'Tipo de Microscopía');
        break;

      case 'biopsiasPrevias':
        error = validateSelect(value, '¿Estudio previo?');
        break;

      case 'estudioPrevioFecha':
        error = '';
        break;

      case 'notas':
        // Las notas son opcionales.
        break;

      case 'diagnostico':
        // El diagnóstico es opcional.
        break;

      default: {
        const exhaustiveCheck: never = fieldName;
        return exhaustiveCheck;
      }
    }

    return error;
  };

  const validateStudyPreviousDate = (
    value: string,
  ): string => {
    if (!value) {
      return 'Debe seleccionar la fecha del estudio previo.';
    }

    if (!isValidCalendarDate(value)) {
      return 'La fecha del estudio previo no es válida.';
    }

    const todayArgentina = getArgentinaDateString();

    /*
     * Las fechas YYYY-MM-DD pueden compararse lexicográficamente
     * porque mantienen el orden cronológico.
     */
    if (value >= todayArgentina) {
      return 'La fecha del estudio previo debe ser anterior a la fecha actual.';
    }

    return '';
  };

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.target;
    const fieldName = name as ValidatableFieldName;

    setFormData((prev) => ({
      ...prev,
      [fieldName]: value,
    }));

    const fieldError = validateField(fieldName, value);

    setErrors((prev) => ({
      ...prev,
      [fieldName]: fieldError,
    }));

    setTouched((prev) => ({
      ...prev,
      [fieldName]: true,
    }));

    if (fieldName === 'dni') {
      setPatientFound(false);
      setPatientEditable(false);
      setEmail('');
    }
  };

  const handleEmailChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = e.target.value;

    setEmail(value);
    setPatientFound(false);
    setPatientEditable(false);
  };

  const handleSelectChange = (
    e: SelectChangeEvent<string>,
  ) => {
    const { name, value } = e.target;
    const fieldName = name as ValidatableFieldName;

    const shouldClearPreviousStudyDate =
      fieldName === 'biopsiasPrevias' && value !== 'Si';

    setFormData((prev) => ({
      ...prev,
      [fieldName]: value,
      ...(shouldClearPreviousStudyDate
        ? { estudioPrevioFecha: '' }
        : {}),
    }));

    const fieldError = validateField(fieldName, value);

    setErrors((prev) => ({
      ...prev,
      [fieldName]: fieldError,
      ...(shouldClearPreviousStudyDate
        ? { estudioPrevioFecha: '' }
        : {}),
    }));

    setTouched((prev) => ({
      ...prev,
      [fieldName]: true,
      ...(shouldClearPreviousStudyDate
        ? { estudioPrevioFecha: false }
        : {}),
    }));
  };

  const handleDateChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = e.target.value;

    setFormData((prev) => ({
      ...prev,
      estudioPrevioFecha: value,
    }));

    const fieldError =
      validateStudyPreviousDate(value);

    setErrors((prev) => ({
      ...prev,
      estudioPrevioFecha: fieldError,
    }));

    setTouched((prev) => ({
      ...prev,
      estudioPrevioFecha: true,
    }));
  };

  const handleBlur = (
    e: React.FocusEvent<
      HTMLInputElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.target;
    const fieldName = name as ValidatableFieldName;

    setTouched((prev) => ({
      ...prev,
      [fieldName]: true,
    }));

    if (mode !== 'create' || fieldName !== 'dni') {
      return;
    }

    const dniValue = value.trim();
    const dniError = validateDni(dniValue);

    if (dniError) {
      setEmail('');
      return;
    }

    setErrorMessage('');
    void fetchPatientDataByDni(dniValue);
  };

  const handleEmailBlur = (
    e: React.FocusEvent<
      HTMLInputElement | HTMLTextAreaElement
    >,
  ) => {
    if (mode !== 'create') {
      return;
    }

    const emailValue = e.target.value.trim();

    if (!emailValue) {
      return;
    }

    const isValidEmail =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue);

    if (!isValidEmail) {
      return;
    }

    setErrorMessage('');
    void fetchPatientDataByEmail(emailValue);
  };

  const handleUploadPedidoMedico = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    setErrorMessage('');

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
    ];

    if (!allowedTypes.includes(file.type)) {
      setErrorMessage('Formato no soportado. Use JPG, PNG, WEBP, GIF o PDF.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('El pedido médico supera el máximo de 5MB.');
      return;
    }

    try {
      setUploadingPedidoMedico(true);
      const formDataUpload = new FormData();
      formDataUpload.append('file', file);

      const response = await fetch('/api/pedido-medico-upload', {
        method: 'POST',
        body: formDataUpload,
      });

      const data = await response.json();

      if (!response.ok || !data.ok || !data.url) {
        setErrorMessage(data.message ?? 'No se pudo subir el pedido médico.');
        return;
      }

      setPedidoMedicoUrl(data.url);
      setSuccessMessage('Pedido médico cargado correctamente.');
    } catch {
      setErrorMessage('Error de red al subir el pedido médico.');
    } finally {
      setUploadingPedidoMedico(false);
    }
  };

  const handleRemovePedidoMedico = async () => {
    if (!pedidoMedicoUrl) return;

    try {
      setErrorMessage('');
      setRemovingPedidoMedico(true);

      const response = await fetch('/api/pedido-medico-upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: pedidoMedicoUrl }),
      });
      const data = await response.json();

      if (!response.ok || !data.ok) {
        setErrorMessage(data.message ?? 'No se pudo quitar el pedido médico.');
        return;
      }

      setPedidoMedicoUrl('');
      setSuccessMessage('Pedido médico quitado correctamente.');
    } catch {
      setErrorMessage('Error de red al quitar el pedido médico.');
    } finally {
      setRemovingPedidoMedico(false);
    }
  };

  const requiredFields: Array<ValidatableFieldName> = [
    'apellido',
    'nombre',
    'fechaNacimiento',
    'dni',
    'telefono',
    'tipoMicroscopia',
    'biopsiasPrevias',
  ];

  const hasValidationErrors = (): boolean => {
    return Object.values(errors).some(
      (error) => error !== '',
    );
  };

  const hasMissingRequiredFields = (): boolean => {
    const missingRequired = requiredFields.some(
      (fieldName) => !formData[fieldName]?.trim(),
    );

    if (formData.biopsiasPrevias === 'Si') {
      return (
        missingRequired ||
        !formData.estudioPrevioFecha?.trim()
      );
    }

    return missingRequired;
  };

  const isFormValid = (): boolean => {
    if (formData.biopsiasPrevias === 'Si') {
      return (
        !hasValidationErrors() &&
        !hasMissingRequiredFields() &&
        !validateStudyPreviousDate(
          formData.estudioPrevioFecha,
        )
      );
    }

    return (
      !hasValidationErrors() &&
      !hasMissingRequiredFields()
    );
  };

  const showError = (
    fieldName: ValidatableFieldName,
  ): boolean => {
    return Boolean(
      touched[fieldName] && errors[fieldName],
    );
  };

  const handleCancel = () => {
    setPatientFound(false);
    setPatientEditable(false);
    setFormData(resolvedInitialData);
    setErrors({});
    setTouched({});
    setSuccessMessage('');
    setErrorMessage('');
    setEmail('');
    setDesdeCusfic(false);
    setPedidoMedicoUrl('');
    setUploadingPedidoMedico(false);
    setRemovingPedidoMedico(false);
  };

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    const allTouched: FormTouched =
      requiredFields.reduce(
        (acc, fieldName) => ({
          ...acc,
          [fieldName]: true,
        }),
        {},
      );

    if (formData.biopsiasPrevias === 'Si') {
      allTouched.estudioPrevioFecha = true;
    }

    setTouched(allTouched);

    if (!isFormValid()) {
      return;
    }

    setSuccessMessage('');
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const dto =
        mapPatientFormDataToCreateDto(formData);

      if (mode === 'edit') {
        if (!patientId) {
          throw new Error(
            'No se pudo actualizar: falta el identificador del paciente.',
          );
        }

        await updatePatient(patientId, dto);

        setSuccessMessage(
          'Paciente actualizado correctamente.',
        );
      } else {
        const payload = {
          dni: formData.dni,
          nombre: formData.nombre,
          apellido: formData.apellido,
          fechaNacimiento: formData.fechaNacimiento,
          email,
          telefono: formData.telefono,
          notas: formData.notas,
          diagnostico: formData.diagnostico,
          material: formData.material,
          profesionalSolicitante:
            formData.profesionalSolicitante,
          obraSocialFamas:
            formData.obraSocialFamas,
          tipoMicroscopia:
            formData.tipoMicroscopia,
          biopsiasPrevias:
            formData.biopsiasPrevias,

          /*
           * La fecha solamente se envía cuando se indicó que existe
           * un estudio previo.
           */
          estudioPrevioFecha:
            formData.biopsiasPrevias === 'Si'
              ? formData.estudioPrevioFecha
              : '',
          pedidoMedicoUrl,
          desdeCusfic,
        };

        const { diagnosisId, sampleCode } =
          await guardarPaciente(payload);

        const qrTargetUrl =
          `${window.location.origin}/informes` +
          `?diagnosisId=${encodeURIComponent(diagnosisId)}`;

        const pdfResponse = await fetch(
          '/api/diagnosisPdf',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              diagnosisId,
              sampleCode,
              qrTargetUrl,
              formData: payload,
            }),
          },
        );

        if (!pdfResponse.ok) {
          throw new Error(
            'Diagnóstico guardado, pero no se pudo generar el PDF.',
          );
        }

        const pdfBlob = await pdfResponse.blob();
        const pdfUrl = URL.createObjectURL(pdfBlob);

        window.open(
          pdfUrl,
          '_blank',
          'noopener,noreferrer',
        );

        setTimeout(
          () => URL.revokeObjectURL(pdfUrl),
          60_000,
        );

        setFormData(initialPatientFormData);
        setPatientFound(false);
        setPatientEditable(false);
        setErrors({});
        setTouched({});
        setEmail('');
        setDesdeCusfic(false);
        setPedidoMedicoUrl('');
        setUploadingPedidoMedico(false);
        setRemovingPedidoMedico(false);

        setSuccessMessage(
          'Diagnóstico guardado y PDF generado correctamente.',
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Ocurrió un error al guardar el paciente.';

      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
    >
      <Paper elevation={2} sx={{ p: 3 }}>
        <Typography
          variant="h2"
          component="h2"
          gutterBottom
          sx={{ mb: 3 }}
        >
          {mode === 'edit'
            ? 'Editar Estudio'
            : 'Nuevo Estudio'}
        </Typography>

        {successMessage && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {successMessage}
          </Alert>
        )}

        {errorMessage && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMessage}
          </Alert>
        )}

        {/* Información del paciente */}
        <Box
          component="fieldset"
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            p: 2,
            mb: 3,
            position: 'relative',
          }}
        >
          <Box
            component="legend"
            sx={{ px: 1, fontWeight: 'bold' }}
          >
            Información del paciente
          </Box>

          {patientFound && !patientEditable && (
            <Tooltip title="Editar datos del paciente">
              <Fab
                size="small"
                color="primary"
                onClick={() => setPatientEditable(true)}
                sx={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                }}
              >
                <EditIcon fontSize="small" />
              </Fab>
            </Tooltip>
          )}

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: '1fr 1fr',
              },
              gap: 2,
            }}
          >
            <Box>
              <TextField
                fullWidth
                label="DNI"
                name="dni"
                type="text"
                value={formData.dni}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Número de DNI"
                error={showError('dni')}
                helperText={
                  showError('dni') ? errors.dni : ''
                }
                disabled={isFormLocked}
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Email"
                name="email"
                type="email"
                value={email}
                onChange={handleEmailChange}
                onBlur={handleEmailBlur}
                placeholder="Se completa automáticamente según DNI"
                disabled={isFormLocked}
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Apellido"
                name="apellido"
                value={formData.apellido}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Ingrese apellido del paciente"
                error={showError('apellido')}
                helperText={
                  showError('apellido')
                    ? errors.apellido
                    : ''
                }
                disabled={isFormLocked}
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Nombre"
                name="nombre"
                value={formData.nombre}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Ingrese nombre del paciente"
                error={showError('nombre')}
                helperText={
                  showError('nombre')
                    ? errors.nombre
                    : ''
                }
                disabled={isFormLocked}
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Teléfono"
                name="telefono"
                type="text"
                value={formData.telefono}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Número de teléfono"
                error={showError('telefono')}
                helperText={
                  showError('telefono')
                    ? errors.telefono
                    : ''
                }
                disabled={isFormLocked}
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Fecha de Nacimiento"
                name="fechaNacimiento"
                type="date"
                value={formData.fechaNacimiento}
                onChange={handleChange}
                onBlur={handleBlur}
                InputLabelProps={{ shrink: true }}
                inputProps={{ max: maxBirthDate }}
                error={showError('fechaNacimiento')}
                helperText={
                  showError('fechaNacimiento')
                    ? errors.fechaNacimiento
                    : ''
                }
                disabled={isFormLocked}
              />
            </Box>
          </Box>
        </Box>

        {/* Información del estudio */}
        <Box
          component="fieldset"
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            p: 2,
            mb: 3,
          }}
        >
          <Box
            component="legend"
            sx={{ px: 1, fontWeight: 'bold' }}
          >
            Información del estudio
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: '1fr 1fr',
              },
              gap: 2,
            }}
          >
            <Box
              sx={{
                gridColumn: {
                  xs: '1',
                  sm: '1 / -1',
                },
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    name="desdeCusfic"
                    checked={desdeCusfic}
                    onChange={(e) => setDesdeCusfic(e.target.checked)}
                  />
                }
                label="Proveniente de CUSFyC"
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Material"
                name="material"
                value={formData.material}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Tipo de material"
                error={showError('material')}
                helperText={
                  showError('material')
                    ? errors.material
                    : ''
                }
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Profesional Solicitante"
                name="profesionalSolicitante"
                value={
                  formData.profesionalSolicitante
                }
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Nombre del profesional"
                error={showError(
                  'profesionalSolicitante',
                )}
                helperText={
                  showError(
                    'profesionalSolicitante',
                  )
                    ? errors.profesionalSolicitante
                    : ''
                }
              />
            </Box>

            <Box>
              <TextField
                fullWidth
                label="Obra Social FAMAS"
                name="obraSocialFamas"
                value={formData.obraSocialFamas}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Obra social o datos FAMAS"
                error={showError('obraSocialFamas')}
                helperText={
                  showError('obraSocialFamas')
                    ? errors.obraSocialFamas
                    : ''
                }
              />
            </Box>

            <Box>
              <FormControl
                fullWidth
                error={showError('tipoMicroscopia')}
              >
                <InputLabel id="microscopia-label">
                  Tipo de Microscopía
                </InputLabel>

                <Select
                  labelId="microscopia-label"
                  id="microscopia-select"
                  name="tipoMicroscopia"
                  value={formData.tipoMicroscopia}
                  onChange={handleSelectChange}
                  onBlur={handleBlur}
                  label="Tipo de Microscopía"
                >
                  <MenuItem value="">
                    Seleccione opción
                  </MenuItem>

                  <MenuItem value="ME">
                    Microscopía electrónica
                  </MenuItem>
                  <MenuItem value="MO">
                    Microscopía óptica
                  </MenuItem>
                </Select>

                {showError('tipoMicroscopia') && (
                  <FormHelperText>
                    {errors.tipoMicroscopia}
                  </FormHelperText>
                )}
              </FormControl>
            </Box>

            <Box>
              <FormControl
                fullWidth
                error={showError('biopsiasPrevias')}
              >
                <InputLabel id="biopsias-label">
                  ¿Estudio previo?
                </InputLabel>

                <Select
                  labelId="biopsias-label"
                  id="biopsias-select"
                  name="biopsiasPrevias"
                  value={formData.biopsiasPrevias}
                  onChange={handleSelectChange}
                  onBlur={handleBlur}
                  label="¿Estudio previo?"
                >
                  <MenuItem value="">
                    Seleccione opción
                  </MenuItem>

                  <MenuItem value="Si">Sí</MenuItem>
                  <MenuItem value="No">No</MenuItem>
                </Select>

                {showError('biopsiasPrevias') && (
                  <FormHelperText>
                    {errors.biopsiasPrevias}
                  </FormHelperText>
                )}
              </FormControl>
            </Box>

            {formData.biopsiasPrevias === 'Si' && (
              <Box>
                <TextField
                  fullWidth
                  label="Fecha del estudio previo"
                  name="estudioPrevioFecha"
                  type="date"
                  value={
                    formData.estudioPrevioFecha
                  }
                  onChange={handleDateChange}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{
                    max: maxPreviousStudyDate,
                  }}
                  error={showError(
                    'estudioPrevioFecha',
                  )}
                  helperText={
                    showError(
                      'estudioPrevioFecha',
                    )
                      ? errors.estudioPrevioFecha
                      : ''
                  }
                />
              </Box>
            )}

            <Box
              sx={{
                gridColumn: {
                  xs: '1',
                  sm: '1 / -1',
                },
              }}
            >
              <TextField
                fullWidth
                label="Notas"
                name="notas"
                value={formData.notas}
                onChange={handleChange}
                placeholder="Este texto es visible en el informe"
                multiline
                rows={3}
              />
            </Box>

            <Box
              sx={{
                gridColumn: {
                  xs: '1',
                  sm: '1 / -1',
                },
              }}
            >
              <TextField
                fullWidth
                label="Observaciones"
                name="diagnostico"
                value={formData.diagnostico}
                onChange={handleChange}
                placeholder="Este texto no es visible en el informe"
                multiline
                rows={3}
              />
            </Box>
          </Box>
        </Box>

        {/* Carga de pedido médico */}
        <Box
          component="fieldset"
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            p: 2,
            mb: 3,
          }}
        >
          <Box
            component="legend"
            sx={{ px: 1, fontWeight: 'bold' }}
          >
            Carga de pedido médico
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            {!pedidoMedicoUrl ? (
              <Button
                variant="outlined"
                component="label"
                disabled={uploadingPedidoMedico || removingPedidoMedico}
              >
                {uploadingPedidoMedico ? 'Subiendo...' : 'Subir pedido médico'}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.gif,.pdf"
                  hidden
                  onChange={handleUploadPedidoMedico}
                />
              </Button>
            ) : (
              <>
                <Button
                  component="a"
                  href={pedidoMedicoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="outlined"
                >
                  Ver pedido médico
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  type="button"
                  disabled={removingPedidoMedico}
                  onClick={handleRemovePedidoMedico}
                >
                  {removingPedidoMedico ? 'Quitando...' : 'Quitar pedido médico'}
                </Button>
              </>
            )}
          </Box>
          <Typography variant="caption" display="block" sx={{ mt: 1 }}>
            Formatos permitidos: JPG, PNG, WEBP, GIF o PDF. Tamaño máximo: 5MB.
          </Typography>
        </Box>

        <Box sx={{ mt: 2 }}>
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              justifyContent: 'flex-end',
            }}
          >
            <Button
              variant="outlined"
              color="secondary"
              disabled={isSubmitting}
              onClick={handleCancel}
            >
              Cancelar
            </Button>

            <Button
              type="submit"
              variant="contained"
              color="primary"
              disabled={
                !isFormValid() || isSubmitting
              }
            >
              {isSubmitting
                ? 'Guardando...'
                : mode === 'edit'
                  ? 'Actualizar estudio'
                  : 'Guardar estudio'}
            </Button>
          </Box>
        </Box>
      </Paper>
    </Box>
  );
}