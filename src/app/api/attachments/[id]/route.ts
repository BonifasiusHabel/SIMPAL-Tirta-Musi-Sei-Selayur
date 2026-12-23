import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { getAttachmentForStream } from '@/services/attachments.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const { attachment, fileBuffer } = await getAttachmentForStream(
      session.user,
      id
    );

    const encodedFileName = encodeURIComponent(attachment.fileName);

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': attachment.mimeType,
        'Content-Length': String(fileBuffer.byteLength),
        'Content-Disposition': `inline; filename="${attachment.fileName.replace(/"/g, '')}"; filename*=UTF-8''${encodedFileName}`,
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
