import { NextRequest, NextResponse } from 'next/server';
import { getPool } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const informeId = request.nextUrl.searchParams.get('informeId')?.trim() ?? '';
  const diagnosisId = request.nextUrl.searchParams.get('diagnosisId')?.trim() ?? '';

  if (!informeId && !diagnosisId) {
    return NextResponse.json(
      { ok: false, message: 'Se debe especificar informeId o diagnosisId.' },
      { status: 400 },
    );
  }

  try {
    const pool = getPool();
    const result = informeId
      ? await pool.query<{ pedidoMedicoUrl: string | null }>(
          `SELECT d."pedidoMedicoUrl"
           FROM "Informes" i
           INNER JOIN "Diagnosis" d ON d.id = i."diagnosisId"
           WHERE i.id = $1
           LIMIT 1`,
          [informeId],
        )
      : await pool.query<{ pedidoMedicoUrl: string | null }>(
          `SELECT "pedidoMedicoUrl"
           FROM "Diagnosis"
           WHERE id = $1
           LIMIT 1`,
          [diagnosisId],
        );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'Estudio no encontrado.' },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, pedidoMedicoUrl: result.rows[0].pedidoMedicoUrl });
  } catch (error) {
    console.error('[getPedidoMedico] Error:', error);
    return NextResponse.json(
      { ok: false, message: 'No se pudo obtener el pedido médico.' },
      { status: 500 },
    );
  }
}
