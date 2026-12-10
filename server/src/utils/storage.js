import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, '../..');

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const ALLOWED_ATTACHMENT_TYPES = {
  ...ALLOWED_IMAGE_TYPES,
  'application/pdf': 'pdf',
};

export function getUploadBaseDir() {
  return path.isAbsolute(env.UPLOAD_DIR)
    ? env.UPLOAD_DIR
    : path.resolve(SERVER_ROOT, env.UPLOAD_DIR);
}

/**
 * Inspect binary magic bytes to determine real file MIME type rather than trusting filename extensions.
 */
export function detectMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return null;
  }

  // PDF: "%PDF-"
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  if (buffer.length < 12) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

async function saveValidatedFile(
  {
    buffer,
    originalName,
    declaredMime,
    uploaderId,
    folder,
    allowedTypes,
    maxBytes,
    unsupportedMessage,
  },
  db = prisma
) {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded file is empty', { statusCode: 400, code: 'EMPTY_FILE' });
  }

  if (buffer.length > maxBytes) {
    throw new AppError(`File exceeds maximum ${Math.round(maxBytes / (1024 * 1024))} MB limit`, {
      statusCode: 400,
      code: 'FILE_TOO_LARGE',
    });
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || !allowedTypes[detectedMime]) {
    throw new AppError(unsupportedMessage, {
      statusCode: 400,
      code: 'UNSUPPORTED_FILE_TYPE',
    });
  }

  if (
    declaredMime &&
    declaredMime !== detectedMime &&
    !(declaredMime === 'image/jpg' && detectedMime === 'image/jpeg')
  ) {
    throw new AppError('File content does not match declared MIME type', {
      statusCode: 400,
      code: 'MIME_MISMATCH',
    });
  }

  const ext = allowedTypes[detectedMime];
  const fileId = crypto.randomUUID();
  const safeFileName = `${fileId}.${ext}`;
  const storageKey = `${folder}/${safeFileName}`;
  const targetDir = path.join(getUploadBaseDir(), folder);
  const targetPath = path.join(targetDir, safeFileName);

  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(targetPath, buffer);

  const url = `/api/v1/files/${storageKey}`;
  const sanitizedOriginal = path.basename(originalName || safeFileName).slice(0, 120);

  return db.fileMetadata.create({
    data: {
      uploaderId,
      storageDriver: env.STORAGE_DRIVER,
      storageKey,
      url,
      originalName: sanitizedOriginal,
      mimeType: detectedMime,
      sizeBytes: buffer.length,
    },
  });
}

export function saveUploadedImage(options, db = prisma) {
  return saveValidatedFile(
    {
      ...options,
      folder: options.folder || 'avatars',
      allowedTypes: ALLOWED_IMAGE_TYPES,
      maxBytes: MAX_IMAGE_BYTES,
      unsupportedMessage: 'Only valid PNG, JPEG, or WebP images are permitted',
    },
    db
  );
}

export function saveUploadedAttachment(options, db = prisma) {
  return saveValidatedFile(
    {
      ...options,
      folder: options.folder || 'attachments',
      allowedTypes: ALLOWED_ATTACHMENT_TYPES,
      maxBytes: MAX_ATTACHMENT_BYTES,
      unsupportedMessage: 'Only valid PNG, JPEG, WebP, or PDF attachments are permitted',
    },
    db
  );
}

export async function deleteLocalUploadIfExists(storageKey) {
  if (!storageKey || storageKey.includes('..')) return;
  const fullPath = path.join(getUploadBaseDir(), storageKey);
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing files during cleanup
  }
}
