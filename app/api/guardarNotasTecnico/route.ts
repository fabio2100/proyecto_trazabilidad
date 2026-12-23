import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getPool } from '@/lib/db';
import { verifyToken } from '@/lib/jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GuardarNotasBody {
  diagnosisId: string;
  cuerpo?: string;
  macroscopia?: string;
  imagenes?: string[];
}

export async function POST(request: NextRequest) {
  let body: GuardarNotasBody;

  try {
    body = (await request.json()) as GuardarNotasBody;
  } catch {
    return NextResponse.json(
      { ok: false, message: 'Cuerpo de solicitud inválido.' },
      { status: 400 },
    );
  }

  const diagnosisId = body.diagnosisId?.trim() ?? '';
  const cuerpo = body.cuerpo?.trim() ?? '';
  const macroscopia = body.macroscopia?.trim() ?? '';
  const imagenes = Array.isArray(body.imagenes)
    ? body.imagenes
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
    : [];

  const hasMacroscopiaField = typeof body.macroscopia === 'string';

  if (!diagnosisId || (!cuerpo && !hasMacroscopiaField)) {
    return NextResponse.json(
      { ok: false, message: 'Los campos diagnosisId y al menos cuerpo o macroscopia son obligatorios.' },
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

    if (perfilId !== 2 && perfilId !== 4) {
      return NextResponse.json(
        { ok: false, message: 'No tiene permisos para guardar notas técnicas.' },
        { status: 403 },
      );
    }

    if (perfilId !== 4) {
      const informeResult = await pool.query<{ estado: string }>(
        'SELECT estado FROM "Informes" WHERE "diagnosisId" = $1',
        [diagnosisId],
      );

      if (informeResult.rows[0]?.estado === 'FINALIZADO') {
        return NextResponse.json(
          { ok: false, message: 'El informe se encuentra finalizado.' },
          { status: 403 },
        );
      }
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      if (cuerpo) {
        await client.query(
          `INSERT INTO "NotasDelTecnico" (id, "diagnosisId", cuerpo, imagenes, "userId")
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT ("diagnosisId")
           DO UPDATE SET cuerpo = EXCLUDED.cuerpo,
                         imagenes = EXCLUDED.imagenes,
                         "userId" = EXCLUDED."userId"`,
          [randomUUID(), diagnosisId, cuerpo, imagenes, userId],
        );
      }

      if (hasMacroscopiaField) {
        await client.query(
          `INSERT INTO "Informes" (id, "diagnosisId", diagnostico, macroscopia, estado, "userId")
           VALUES ($1, $2, '', $3, 'BORRADOR', $4)
           ON CONFLICT ("diagnosisId") DO UPDATE
           SET macroscopia = EXCLUDED.macroscopia,
               "userId" = EXCLUDED."userId"`,
          [randomUUID(), diagnosisId, macroscopia || null, userId],
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return NextResponse.json({ ok: true, message: 'Datos del técnico guardados correctamente.' });
  } catch (error) {
    console.error('[guardarNotasTecnico] Error:', error);
    return NextResponse.json(
      { ok: false, message: 'No se pudieron guardar los datos del técnico.' },
      { status: 500 },
    );
  }
}
