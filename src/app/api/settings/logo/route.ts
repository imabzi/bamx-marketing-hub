import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, route } from '@/lib/http';
import { sniffImage } from '@/lib/imageType';
import { apiMember } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';

export const runtime = 'nodejs';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;


export const POST = route(async (request) => {
  const admin = await apiMember('settings.manage');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_LOGO_BYTES) throw new ApiError(413, 'file_too_large', 'The logo must be smaller than 2 MB.');
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length === 0) throw new ApiError(400, 'empty_upload', 'No image was received.');
  if (body.length > MAX_LOGO_BYTES) throw new ApiError(413, 'file_too_large', 'The logo must be smaller than 2 MB.');
  const type = sniffImage(body);
  if (!type) throw new ApiError(415, 'unsupported_image', 'Upload a PNG, JPEG or WebP image.');

  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: admin.workspaceId } });
  const key = storageKeys.logo(admin.workspaceId, randomUUID(), type.ext);
  await storage.put(key, body, { contentType: type.contentType, size: body.length });
  await db.workspace.update({ where: { id: admin.workspaceId }, data: { logoStorageKey: key } });
  if (workspace.logoStorageKey) await storage.delete(workspace.logoStorageKey).catch(() => undefined);
  await logActivity({ workspaceId: admin.workspaceId, userId: admin.userId, action: 'SETTINGS_UPDATED', metadata: { field: 'logo' } });
  return NextResponse.json({ ok: true });
});

export const DELETE = route(async () => {
  const admin = await apiMember('settings.manage');
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: admin.workspaceId } });
  await db.workspace.update({ where: { id: admin.workspaceId }, data: { logoStorageKey: null } });
  if (workspace.logoStorageKey) await storage.delete(workspace.logoStorageKey).catch(() => undefined);
  return NextResponse.json({ ok: true });
});
