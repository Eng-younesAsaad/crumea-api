import type { RequestHandler } from 'express';
import { sendSuccess } from '../../lib/api-response.js';
import { healthService } from './health.service.js';

export const getHealth: RequestHandler = (_req, res) => {
  sendSuccess(res, healthService.getStatus());
};
