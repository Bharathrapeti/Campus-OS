import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { AppError } from '../../errors/AppError.js';
import { getUploadBaseDir } from '../../utils/storage.js';

const router = Router();

const ALLOWED_FOLDERS = new Set(['avatars', 'attachments', 'lost-found']);
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(png|jpg|webp|pdf)$/;

const CONTENT_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

router.get('/:folder/:filename', async (req, res, next) => {
  try {
    const { folder, filename } = req.params;
    if (!ALLOWED_FOLDERS.has(folder) || !SAFE_FILENAME_RE.test(filename)) {
      throw new AppError('File not found', { statusCode: 404, code: 'NOT_FOUND' });
    }

    const filePath = path.join(getUploadBaseDir(), folder, filename);
    const data = await fs.readFile(filePath).catch(() => null);
    if (!data) {
      throw new AppError('File not found', { statusCode: 404, code: 'NOT_FOUND' });
    }

    const ext = path.extname(filename);
    res.setHeader('Content-Type', CONTENT_TYPES[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (ext === '.pdf' || folder === 'attachments') {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(data);
  } catch (err) {
    next(err);
  }
});

export default router;
