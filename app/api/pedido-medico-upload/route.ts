import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { verifyToken } from '@/lib/jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

export async function POST(request: NextRequest) {
  const token = request.cookies.get('session')?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: 'No autenticado.' }, { status: 401 });
  }

  try {
    await verifyToken(token);

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
    const supabaseBucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'notas-tecnico';

    if (!supabaseUrl || !supabaseSecretKey) {
      return NextResponse.json(
        { ok: false, message: 'Falta configuración de Supabase (SUPABASE_URL / SUPABASE_SECRET_KEY).' },
        { status: 500 },
      );
    }

    const formData = await request.formData();
    const fileValue = formData.get('file');

    if (!(fileValue instanceof File)) {
      return NextResponse.json({ ok: false, message: 'No se recibió archivo.' }, { status: 400 });
    }

    const ext = MIME_TO_EXT[fileValue.type];
    if (!ext) {
      return NextResponse.json(
        { ok: false, message: 'Formato no soportado. Use JPG, PNG, WEBP, GIF o PDF.' },
        { status: 400 },
      );
    }

    if (fileValue.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { ok: false, message: 'El pedido médico supera el máximo de 5MB.' },
        { status: 400 },
      );
    }

    const supabase = createClient(supabaseUrl, supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const filename = `${Date.now()}-${randomUUID()}${ext}`;
    const objectPath = `pedidos-medicos/${filename}`;
    const buffer = Buffer.from(await fileValue.arrayBuffer());

    const uploadResult = await supabase.storage
      .from(supabaseBucket)
      .upload(objectPath, buffer, {
        contentType: fileValue.type,
        upsert: false,
      });

    if (uploadResult.error) {
      console.error('[pedido-medico-upload] Supabase upload error:', uploadResult.error);
      return NextResponse.json(
        { ok: false, message: 'No se pudo subir el pedido médico.' },
        { status: 500 },
      );
    }

    const { data } = supabase.storage.from(supabaseBucket).getPublicUrl(objectPath);

    return NextResponse.json({ ok: true, url: data.publicUrl });
  } catch (error) {
    console.error('[pedido-medico-upload] Error:', error);
    return NextResponse.json(
      { ok: false, message: 'No se pudo subir el pedido médico.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const token = request.cookies.get('session')?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: 'No autenticado.' }, { status: 401 });
  }

  try {
    await verifyToken(token);

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
    const supabaseBucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'notas-tecnico';

    if (!supabaseUrl || !supabaseSecretKey) {
      return NextResponse.json(
        { ok: false, message: 'Falta configuración de Supabase (SUPABASE_URL / SUPABASE_SECRET_KEY).' },
        { status: 500 },
      );
    }

    const body = await request.json();
    if (typeof body.url !== 'string') {
      return NextResponse.json({ ok: false, message: 'URL de pedido médico no válida.' }, { status: 400 });
    }

    let fileUrl: URL;
    try {
      fileUrl = new URL(body.url);
    } catch {
      return NextResponse.json({ ok: false, message: 'URL de pedido médico no válida.' }, { status: 400 });
    }
    const configuredUrl = new URL(supabaseUrl);
    const publicPathPrefix = `/storage/v1/object/public/${encodeURIComponent(supabaseBucket)}/`;

    if (
      fileUrl.origin !== configuredUrl.origin ||
      !fileUrl.pathname.startsWith(publicPathPrefix)
    ) {
      return NextResponse.json({ ok: false, message: 'URL de pedido médico no válida.' }, { status: 400 });
    }

    const objectPath = decodeURIComponent(fileUrl.pathname.slice(publicPathPrefix.length));
    if (!/^pedidos-medicos\/\d+-[0-9a-f-]{36}\.(jpg|png|webp|gif|pdf)$/i.test(objectPath)) {
      return NextResponse.json({ ok: false, message: 'Archivo de pedido médico no válido.' }, { status: 400 });
    }

    const supabase = createClient(supabaseUrl, supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.storage
      .from(supabaseBucket)
      .remove([objectPath]);

    if (error) {
      console.error('[pedido-medico-upload] Supabase remove error:', error);
      return NextResponse.json(
        { ok: false, message: 'No se pudo quitar el pedido médico.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[pedido-medico-upload] Error al quitar pedido médico:', error);
    return NextResponse.json(
      { ok: false, message: 'No se pudo quitar el pedido médico.' },
      { status: 500 },
    );
  }
}
