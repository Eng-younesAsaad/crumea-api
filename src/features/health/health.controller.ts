import type { RequestHandler } from 'express';
import { sendSuccess } from '../../lib/api-response.js';
import { healthService } from './health.service.js';

export const getHealth: RequestHandler = async (_req, res) => {
  sendSuccess(res, await healthService.getStatus());
};
