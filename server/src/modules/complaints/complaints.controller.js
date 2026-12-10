import { AppError } from '../../errors/AppError.js';
import { sendSuccess } from '../../shared/response.js';
import * as complaintsService from './complaints.service.js';

export async function list(req, res, next) {
  try {
    const result = await complaintsService.listComplaints(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const complaint = await complaintsService.getComplaintById(req.auth, req.params.id);
    sendSuccess(res, { complaint });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const complaint = await complaintsService.createComplaint(req.auth, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { complaint }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function uploadEvidence(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('Please attach an evidence file under the "evidence" field', {
        statusCode: 400,
        code: 'FILE_REQUIRED',
      });
    }
    const complaint = await complaintsService.uploadComplaintEvidence(
      req.auth,
      req.params.id,
      req.file
    );
    sendSuccess(res, { complaint }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function getEvidence(req, res, next) {
  try {
    const file = await complaintsService.getComplaintEvidenceFile(req.auth, req.params.id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
}

export async function assign(req, res, next) {
  try {
    const complaint = await complaintsService.assignComplaint(req.auth, req.params.id, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { complaint });
  } catch (err) {
    next(err);
  }
}

export async function comment(req, res, next) {
  try {
    const complaint = await complaintsService.addComment(req.auth, req.params.id, req.body);
    sendSuccess(res, { complaint }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const complaint = await complaintsService.updateComplaintStatus(
      req.auth,
      req.params.id,
      req.body,
      { ipAddress: req.ip || null }
    );
    sendSuccess(res, { complaint });
  } catch (err) {
    next(err);
  }
}
