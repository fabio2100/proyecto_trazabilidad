import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getPool } from '@/lib/db';
import { verifyToken } from '@/lib/jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GuardarInformeBody {
  diagnosisId: string;
  diagnostico?: string;
  informe?: string;
  microscopia?: string;
  macroscopia?: string;
  borrador?: boolean;
}

export async function POST(request: NextRequest) {
  let body: GuardarInformeBody;

  try {
    body = (await request.json()) as GuardarInformeBody;
  } catch {
    return NextResponse.json(
      { ok: false, message: 'Cuerpo de solicitud inválido.' },
      { status: 400 },
    );
  }

  const diagnosisId = body.diagnosisId?.trim() ?? '';
  const diagnostico = (body.diagnostico ?? body.informe ?? '').trim();
  const microscopia = body.microscopia?.trim() ?? '';
  const macroscopia = body.macroscopia?.trim() ?? '';

  const estado = body.borrador === true ? 'BORRADOR' : 'FINALIZADO';

  // Un borrador puede estar incompleto; para finalizar se exige el diagnóstico
  const hasContenido = estado === 'BORRADOR'
    ? Boolean(diagnostico || microscopia || macroscopia)
    : Boolean(diagnostico);

  if (!diagnosisId || !hasContenido) {
    return NextResponse.json(
      {
        ok: false,
        message: estado === 'BORRADOR'
          ? 'Debe completar al menos un campo para guardar el borrador.'
          : 'Los campos diagnosisId y diagnostico son obligatorios.',
      },
      { status: 400 },
    );
  }

  try {
    const sessionToken = request.cookies.get('session')?.value;
    if (!sessionToken) {
      return NextResponse.json({ ok: false, message: 'No autenticado.' }, { status: 401 });
    }
    const { userId } = await verifyToken(sessionToken);

    const pool = getPool();

    const userResult = await pool.query<{ perfilId: number }>(
      'SELECT "perfilId" FROM "Users" WHERE id = $1',
      [userId],
    );
    const perfilId = userResult.rows[0]?.perfilId;

    if (perfilId !== 3 && perfilId !== 4) {
      return NextResponse.json(
        { ok: false, message: 'No tiene permisos para guardar informes.' },
        { status: 403 },
      );
    }

    // Un informe finalizado solo puede modificarlo el superadministrador (perfil 4)
    const saveResult = await pool.query(
      `INSERT INTO "Informes" (id, "diagnosisId", diagnostico, microscopia, macroscopia, estado, "userId")
       VALUES ($1, $2, $3, $4, $5, $8::"InformeEstado", $6)
       ON CONFLICT ("diagnosisId") DO UPDATE
       SET diagnostico = EXCLUDED.diagnostico,
           microscopia = EXCLUDED.microscopia,
           macroscopia = EXCLUDED.macroscopia,
           estado = EXCLUDED.estado,
           "userId" = EXCLUDED."userId"
       WHERE "Informes".estado <> 'FINALIZADO' OR $7::boolean`,
      [randomUUID(), diagnosisId, diagnostico, microscopia || null, macroscopia || null, userId, perfilId === 4, estado],
    );

    if (saveResult.rowCount === 0) {
      return NextResponse.json(
        { ok: false, message: 'El informe está finalizado y solo el superadministrador puede editarlo.' },
        { status: 403 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: estado === 'BORRADOR'
        ? 'Borrador guardado correctamente.'
        : 'Diagnóstico guardado correctamente.',
    });
  } catch (error) {
    console.error('[guardarInforme] Error:', error);
    return NextResponse.json(
      { ok: false, message: 'No se pudo guardar el informe.' },
      { status: 500 },
    );
  }
}