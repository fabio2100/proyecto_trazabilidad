import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { verifyToken } from '@/lib/jwt';
import { getPool } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const FIRMA_WIDTH = 400;
const FIRMA_HEIGHT = 100;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PERFILES_CON_FIRMA = ['medico'];

interface UserRow {
  firma: string | null;
  perfilTipo: string | null;
}

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/** Devuelve el usuario de la sesión, o null si no hay sesión válida. */
async function getSessionUser(request: NextRequest) {
  const token = request.cookies.get('session')?.value;
  if (!token) return null;

  let userId: string;
  try {
    userId = (await verifyToken(token)).userId;
  } catch {
    return null;
  }

  const result = await getPool().query<UserRow>(
    `SELECT u.firma, p.tipo AS "perfilTipo"
     FROM "Users" u
     LEFT JOIN "Perfiles" p ON p.id = u."perfilId"
     WHERE u.id = $1`,
    [userId],
  );

  const user = result.rows[0];
  if (!user) return null;

  return {
    userId,
    firma: user.firma,
    puedeFirmar: PERFILES_CON_FIRMA.includes(user.perfilTipo ?? ''),
  };
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return fail('No autenticado.', 401);

    return NextResponse.json({ ok: true, firma: user.firma, puedeFirmar: user.puedeFirmar });
  } catch (error) {
    console.error('[firma] Error al consultar:', error);
    return fail('No se pudo consultar la firma.', 500);
  }
}

/** Sube la firma ajustada a 400x100 y la asigna al usuario de la sesión. */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return fail('No autenticado.', 401);
    if (!user.puedeFirmar) {
      return fail('Solo los médicos pueden cargar una firma.', 403);
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
    const supabaseBucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'notas-tecnico';

    if (!supabaseUrl || !supabaseSecretKey) {
      return fail('Falta configuración de Supabase (SUPABASE_URL / SUPABASE_SECRET_KEY).', 500);
    }

    const file = (await request.formData()).get('file');

    if (!(file instanceof File)) return fail('No se recibió archivo.', 400);
    if (!ALLOWED_TYPES.includes(file.type)) {
      return fail('Formato no soportado. Use JPG, PNG o WEBP.', 400);
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return fail('La firma supera el máximo de 4MB.', 400);
    }

    let image: Buffer;
    try {
      // "contain" ajusta a 400x100 sin deformar; el espacio sobrante queda transparente.
      image = await sharp(Buffer.from(await file.arrayBuffer()))
        .rotate()
        .resize(FIRMA_WIDTH, FIRMA_HEIGHT, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 0 },
        })
        .png()
        .toBuffer();
    } catch {
      return fail('El archivo no es una imagen válida.', 400);
    }

    const supabase = createClient(supabaseUrl, supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const objectPath = `firmas/${user.userId}/${Date.now()}-${randomUUID()}.png`;

    const upload = await supabase.storage
      .from(supabaseBucket)
      .upload(objectPath, image, { contentType: 'image/png', upsert: false });

    if (upload.error) {
      console.error('[firma] Supabase upload error:', upload.error);
      return fail('No se pudo subir la firma.', 500);
    }

    const { data } = supabase.storage.from(supabaseBucket).getPublicUrl(objectPath);

    await getPool().query('UPDATE "Users" SET firma = $1 WHERE id = $2', [
      data.publicUrl,
      user.userId,
    ]);

    return NextResponse.json({ ok: true, firma: data.publicUrl });
  } catch (error) {
    console.error('[firma] Error al guardar:', error);
    return fail('No se pudo guardar la firma.', 500);
  }
}
