import { NextFunction, Request, Response } from 'express';
import logger from '../services/logger';

/**
 * The Azure DevOps collections this service may talk to, from ADO_ALLOWED_ORG_URLS (comma separated, e.g.
 * "https://tfs.example/tfs/Collection"). Callers choose the address of every request and send their token with it,
 * so without this list they could point the service at any server. An empty list allows nothing.
 */
const canonical = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return null;
  }
};

export const isAllowedOrgUrl = (value: unknown): boolean => {
  const wanted = canonical(value);
  if (!wanted) return false;
  return String(process.env.ADO_ALLOWED_ORG_URLS || '')
    .split(',')
    .some((entry) => canonical(entry) === wanted);
};

export const enforceAllowedOrgUrl = (req: Request, res: Response, next: NextFunction): void => {
  const orgUrl = req.body?.orgUrl;
  if (orgUrl === undefined || orgUrl === null || orgUrl === '' || isAllowedOrgUrl(orgUrl)) {
    next();
    return;
  }
  logger.warn(`Refused a server address that is not listed in ADO_ALLOWED_ORG_URLS (${req.path})`);
  res.status(403).json({ message: 'This Azure DevOps server address is not allowed by the DocGen configuration.' });
};
