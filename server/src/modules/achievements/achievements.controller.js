import { sendSuccess } from '../../shared/response.js';
import * as achievementsService from './achievements.service.js';

export async function getMyPortfolio(req, res, next) {
  try {
    const portfolio = await achievementsService.getMyPortfolio(req.auth.userId);
    sendSuccess(res, portfolio);
  } catch (err) {
    next(err);
  }
}

export async function getPublicPortfolio(req, res, next) {
  try {
    const portfolio = await achievementsService.getPublicPortfolio(req.auth, req.params.userId);
    sendSuccess(res, portfolio);
  } catch (err) {
    next(err);
  }
}

export async function updateVisibility(req, res, next) {
  try {
    const achievement = await achievementsService.toggleAchievementVisibility(
      req.auth.userId,
      req.params.id,
      req.body
    );
    sendSuccess(res, { achievement });
  } catch (err) {
    next(err);
  }
}

export async function issue(req, res, next) {
  try {
    const achievement = await achievementsService.issueVerifiedAchievement(req.auth, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { achievement }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}
