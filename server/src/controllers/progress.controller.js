import * as progressService from '../services/progress.service.js';

export async function getProgress(req, res) {
  res.json({ data: await progressService.getProgress(req.validated.params.id) });
}

export async function saveProgress(req, res) {
  const { params, body } = req.validated;
  res.json({ data: await progressService.saveProgress(params.id, body) });
}
