import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getPool } from '@/lib/db';
import { verifyToken } from '@/lib/jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUSINESS_TIME_ZONE = 'America/Argentina/Buenos_Aires';

interface GuardarPacienteBody {
  dni: string;
  nombre: string;
  apellido: string;
  fechaNacimiento: string;
  email: string;
  telefono?: string;
  notas?: string;
  diagnostico?: string;
  material?: string;
  profesionalSolicitante?: string;
  obraSocialFamas?: string;
  tipoMicroscopia: string;
  biopsiasPrevias: string;
  estudioPrevioFecha?: string;
  pedidoMedicoUrl?: string;
  desdeCusfic?: boolean;
}

interface PatientRow {
  nombre: string;
  apellido: string;
  fechaNacimiento: Date | null;
  email: string;
  telefono: string | null;
}

interface YearAndMonth {
  year: number;
  month: number;
}

function normalizeYesNo(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Obtiene la fecha calendario actual en Argentina con formato YYYY-MM-DD.
 */
function getBusinessDateString(date = new Date()): string {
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
    throw new Error('No se pudo determinar la fecha de negocio.');
  }

  return `${year}-${month}-${day}`;
}

/**
 * Obtiene año y mes actuales según la zona horaria de Argentina.
 */
function getBusinessYearAndMonth(date = new Date()): YearAndMonth {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);

  const year = Number(
    parts.find((part) => part.type === 'year')?.value,
  );

  const month = Number(
    parts.find((part) => part.type === 'month')?.value,
  );

  if (!Number.isInteger(year) || year <= 0) {
    throw new Error(
      'No se pudo determinar el año de negocio para el sampleCode.',
    );
  }

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(
      'No se pudo determinar el mes de negocio para el sampleCode.',
    );
  }

  return { year, month };
}

/**
 * Extrae el año y el mes de una fecha calendario YYYY-MM-DD.
 *
 * Debe invocarse después de validar la fecha con isValidCalendarDate().
 */
function getYearAndMonthFromCalendarDate(value: string): YearAndMonth {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new Error(
      'No se pudo obtener el año y el mes del estudio previo.',
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (!Number.isInteger(year) || year <= 0) {
    throw new Error(
      'El año del estudio previo no es válido para el sampleCode.',
    );
  }

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(
      'El mes del estudio previo no es válido para el sampleCode.',
    );
  }

  return { year, month };
}

/**
 * Verifica que el valor sea una fecha calendario real en formato YYYY-MM-DD.
 *
 * Evita aceptar valores como 2026-02-31.
 */
function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcDate = new Date(Date.UTC(year, month - 1, day));

  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Convierte YYYY-MM-DD al comienzo de ese día en Argentina.
 *
 * Argentina utiliza UTC-03:00, por lo que el valor se guarda como un instante
 * equivalente a las 00:00 del día seleccionado en Buenos Aires.
 */
function toArgentinaMidnightDate(value: string): Date {
  return new Date(`${value}T00:00:00-03:00`);
}

export async function POST(request: NextRequest) {
  let body: GuardarPacienteBody;

  const token = request.cookies.get('session')?.value;
  if (!token) {
    return NextResponse.json(
      { ok: false, message: 'No autenticado.' },
      { status: 401 },
    );
  }

  let creatorUserId = '';
  try {
    const payload = await verifyToken(token);
    creatorUserId = payload.userId;
  } catch {
    return NextResponse.json(
      { ok: false, message: 'Token inválido.' },
      { status: 401 },
    );
  }

  try {
    body = (await request.json()) as GuardarPacienteBody;
  } catch {
    return NextResponse.json(
      { ok: false, message: 'Cuerpo de solicitud inválido.' },
      { status: 400 },
    );
  }

  const {
    dni,
    nombre,
    apellido,
    fechaNacimiento,
    email,
    telefono,
    notas,
    diagnostico,
    material,
    profesionalSolicitante,
    obraSocialFamas,
    tipoMicroscopia,
    biopsiasPrevias,
    estudioPrevioFecha,
    pedidoMedicoUrl,
    desdeCusfic,
  } = body;

  if (
    !dni ||
    !nombre ||
    !apellido ||
    !fechaNacimiento ||
    !email ||
    !tipoMicroscopia ||
    !biopsiasPrevias
  ) {
    return NextResponse.json(
      { ok: false, message: 'Faltan campos obligatorios.' },
      { status: 400 },
    );
  }

  if (!isValidCalendarDate(fechaNacimiento)) {
    return NextResponse.json(
      { ok: false, message: 'La fecha de nacimiento no es válida.' },
      { status: 400 },
    );
  }

  const fechaNacimientoValue = toArgentinaMidnightDate(fechaNacimiento);

  if (Number.isNaN(fechaNacimientoValue.getTime())) {
    return NextResponse.json(
      { ok: false, message: 'La fecha de nacimiento no es válida.' },
      { status: 400 },
    );
  }

  const normalizedTipoMicroscopia = tipoMicroscopia
    .trim()
    .toUpperCase();

  if (
    normalizedTipoMicroscopia !== 'ME' &&
    normalizedTipoMicroscopia !== 'MO'
  ) {
    return NextResponse.json(
      {
        ok: false,
        message: 'Tipo de microscopía no válido.',
      },
      { status: 400 },
    );
  }

  const normalizedBiopsiasPrevias = normalizeYesNo(biopsiasPrevias);

  if (
    normalizedBiopsiasPrevias !== 'si' &&
    normalizedBiopsiasPrevias !== 'no'
  ) {
    return NextResponse.json(
      {
        ok: false,
        message: 'Debe indicar si existe un estudio previo.',
      },
      { status: 400 },
    );
  }

  const biopsiasPreviasBool = normalizedBiopsiasPrevias === 'si';
  const normalizedEstudioPrevioFecha =
    estudioPrevioFecha?.trim() ?? '';

  let estudioPrevioFechaValue: Date | null = null;
  let sampleCodeYearAndMonth: YearAndMonth;

  if (biopsiasPreviasBool) {
    if (!normalizedEstudioPrevioFecha) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Debe seleccionar la fecha del estudio previo.',
        },
        { status: 400 },
      );
    }

    if (!isValidCalendarDate(normalizedEstudioPrevioFecha)) {
      return NextResponse.json(
        {
          ok: false,
          message: 'La fecha del estudio previo no es válida.',
        },
        { status: 400 },
      );
    }

    const todayArgentina = getBusinessDateString();

    /*
     * Las cadenas YYYY-MM-DD conservan el orden cronológico al compararlas.
     * De esta forma evitamos errores por UTC o por la hora del servidor.
     */
    if (normalizedEstudioPrevioFecha >= todayArgentina) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'La fecha del estudio previo debe ser anterior a la fecha actual.',
        },
        { status: 400 },
      );
    }

    estudioPrevioFechaValue = toArgentinaMidnightDate(
      normalizedEstudioPrevioFecha,
    );

    if (Number.isNaN(estudioPrevioFechaValue.getTime())) {
      return NextResponse.json(
        {
          ok: false,
          message: 'La fecha del estudio previo no es válida.',
        },
        { status: 400 },
      );
    }

    /*
     * Para un estudio previo, el año y el mes del código se obtienen de la
     * fecha histórica seleccionada. Por ejemplo, 2020-03-15 genera un código
     * perteneciente a la secuencia LHE-20-03-NNNN.
     */
    sampleCodeYearAndMonth = getYearAndMonthFromCalendarDate(
      normalizedEstudioPrevioFecha,
    );
  } else {
    /*
     * Para un estudio nuevo, el año y el mes se obtienen de la fecha actual
     * del laboratorio en la zona horaria de Argentina.
     */
    sampleCodeYearAndMonth = getBusinessYearAndMonth();
  }

  /*
   * Cuando se selecciona "No", estudioPrevioFechaValue permanece en null,
   * aunque el cliente haya enviado accidentalmente una fecha.
   */

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Manejo de la tabla Patients: upsert manual.
    const patientResult = await client.query<PatientRow>(
      `SELECT nombre, apellido, "fechaNacimiento", email, telefono
       FROM "Patients"
       WHERE dni = $1`,
      [dni],
    );

    const existing = patientResult.rows[0] ?? null;
    const telefonoValue = telefono?.trim() || null;

    if (!existing) {
      await client.query(
        `INSERT INTO "Patients"
         (dni, nombre, apellido, "fechaNacimiento", email, telefono)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          dni,
          nombre,
          apellido,
          fechaNacimientoValue,
          email,
          telefonoValue,
        ],
      );
    } else {
      const changed =
        existing.nombre !== nombre ||
        existing.apellido !== apellido ||
        (existing.fechaNacimiento
          ? existing.fechaNacimiento.toISOString().slice(0, 10)
          : '') !== fechaNacimiento ||
        existing.email !== email ||
        (existing.telefono ?? null) !==
          (telefonoValue ?? null);

      if (changed) {
        await client.query(
          `UPDATE "Patients"
           SET nombre = $2,
               apellido = $3,
               "fechaNacimiento" = $4,
               email = $5,
               telefono = $6
           WHERE dni = $1`,
          [
            dni,
            nombre,
            apellido,
            fechaNacimientoValue,
            email,
            telefonoValue,
          ],
        );
      }
    }

    // 2. Generar el código de muestra atómico por año (sin mes en el formato).
    const { year } = sampleCodeYearAndMonth;
    const shortYear = String(year).slice(-2);

    const sequenceResult = await client.query<{
      sequenceNumber: number;
    }>(
      `INSERT INTO "DiagnosisSequence"
         ("year", "month", "lastValue")
       VALUES ($1, 0, 0)
       ON CONFLICT ("year", "month")
       DO UPDATE
       SET "lastValue" =
         "DiagnosisSequence"."lastValue" + 1
       RETURNING "lastValue" AS "sequenceNumber"`,
      [year],
    );

    const sequenceNumber = Number(
      sequenceResult.rows[0]?.sequenceNumber,
    );

    if (
      !Number.isInteger(sequenceNumber) ||
      sequenceNumber < 0 ||
      sequenceNumber > 9999
    ) {
      throw new Error(
        'Se alcanzó o no se pudo obtener la secuencia mensual de diagnósticos.',
      );
    }

    const formattedSequence = String(sequenceNumber).padStart(
      4,
      '0',
    );

    const sampleCode =
      `${normalizedTipoMicroscopia}-${shortYear}-${formattedSequence}`;

    // 3. Insertar el nuevo diagnóstico.
    const diagnosisId = randomUUID();

    await client.query(
      `INSERT INTO "Diagnosis"
       (
         id,
         "sampleCode",
         "patientId",
         "userId",
         diagnosis,
         material,
         "profesionalSolicitante",
         "biopsasPrevias",
         "estudioPrevioFecha",
         "pedidoMedicoUrl",
         desdecusfic,
         notas,
         "obraSocialFamas"
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        diagnosisId,
        sampleCode,
        dni,
        creatorUserId,
        // Los campos opcionales sin contenido se guardan como NULL.
        diagnostico?.trim() || null,
        material?.trim() || null,
        profesionalSolicitante?.trim() || null,
        biopsiasPreviasBool,
        estudioPrevioFechaValue,
        pedidoMedicoUrl,
        desdeCusfic === true,
        notas?.trim() || null,
        obraSocialFamas?.trim() || null,
      ],
    );

    await client.query('COMMIT');

    return NextResponse.json({
      ok: true,
      message:
        'Paciente y diagnóstico guardados correctamente.',
      diagnosisId,
      sampleCode,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[guardar_paciente] Error:', error);

    return NextResponse.json(
      {
        ok: false,
        message:
          'No se pudo guardar el paciente. Intente nuevamente.',
      },
      { status: 500 },
    );
  } finally {
    client.release();
  }
}