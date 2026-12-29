import { NextRequest, NextResponse } from 'next/server';
import { getPool } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface DiagnosisRow {
  id: string;
  patientId: string;
  patientNombre: string | null;
  patientApellido: string | null;
  patientEmail: string | null;
  patientTelefono: string | null;
  patientFechaNacimiento: Date | null;
  creatorName: string | null;
  diagnosis: string | null;
  notas: string | null;
  material: string | null;
  profesionalSolicitante: string | null;
  biopsasPrevias: boolean;
  createdAt: Date;
  informeId: string | null;
  informeCuerpo: string | null;
  informeMicroscopia: string | null;
  informeMacroscopia: string | null;
  informeEstado: 'BORRADOR' | 'FINALIZADO' | null;
  notasTecnicoId: string | null;
  notasTecnicoCuerpo: string | null;
  notasTecnicoImagenes: string[];
  pedidoMedicoUrl: string | null;
}

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim() ?? '';

  if (!id) {
    return NextResponse.json(
      { ok: false, message: 'El parámetro id es requerido.' },
      { status: 400 },
    );
  }

  try {
    const pool = getPool();
    const result = await pool.query<DiagnosisRow>(
      `SELECT d.id, d."patientId",
          p.nombre AS "patientNombre", p.apellido AS "patientApellido",
          p.email AS "patientEmail", p.telefono AS "patientTelefono", p."fechaNacimiento" AS "patientFechaNacimiento",
        u.name AS "creatorName",
              d.diagnosis, d.notas, d.material, d."profesionalSolicitante", d."biopsasPrevias", d."createdAt",
              d."pedidoMedicoUrl",
            i.id AS "informeId", i.diagnostico AS "informeCuerpo",
              i.microscopia AS "informeMicroscopia", i.macroscopia AS "informeMacroscopia", i.estado AS "informeEstado",
              n.id AS "notasTecnicoId", n.cuerpo AS "notasTecnicoCuerpo",
              COALESCE(n.imagenes, ARRAY[]::TEXT[]) AS "notasTecnicoImagenes",
              d."pedidoMedicoUrl"
       FROM "Diagnosis" d
       LEFT JOIN "Patients" p ON d."patientId" = p.dni
      LEFT JOIN "Users" u ON d."userId" = u.id
       LEFT JOIN "Informes" i ON i."diagnosisId" = d.id
       LEFT JOIN "NotasDelTecnico" n ON n."diagnosisId" = d.id
       WHERE d.id = $1
       LIMIT 1`,
      [id],
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'Estudio no encontrado' },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, data: result.rows[0] });
  } catch (error) {
    console.error('Error al obtener diagnóstico:', error);
    return NextResponse.json(
      { ok: false, message: 'Error al obtener el diagnóstico.' },
      { status: 500 },
    );
  }
}
