import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import { audit } from '../audit.js';
import { checkRate } from '../rateLimit.js';
import { getRecommendations, explainRecommendations } from '../services/recommendationService.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  res.json(await getRecommendations(req.user));
}));

router.post('/explain', asyncHandler(async (req, res) => {
  checkRate(`explain:${req.user.id}`, 10, 60_000);
  const { text, mode } = await explainRecommendations(req.user, req.lang);
  await audit({ userId: req.user.id, action: 'RECOMMENDATIONS_EXPLAINED', details: { mode }, ip: req.ip });
  res.json({ text, mode });
}));

export default router;
