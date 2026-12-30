/**
 * Every request to the gateway comes from someone Azure DevOps knows. The caller sends the collection address and
 * their token (headers, or the body fields the generation requests already carry); the gateway asks that
 * collection who the token belongs to. Only collections in ADO_ALLOWED_ORG_URLS are asked.
 */
import { NextFunction, Request, Response } from 'express';
import { createHash } from 'crypto';
import axios from 'axios';
import logger from '../../util/logger';
import { isAllowedOrgUrl } from '../../util/allowedOrgUrls';
import { hasValidSignature } from './signedLinks';

export interface AdoUser {
  id: string;
  displayName: string;
}

const ANONYMOUS_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const REMEMBER_MS = 5 * 60 * 1000;
const REMEMBER_MAX = 1000;
const seen = new Map<string, { user: AdoUser; until: number }>();

export const resetAdoUserCache = (): void => seen.clear();

const isOpen = (method: string, path: string): boolean =>
  path === '/health' ||
  path === '/ready' ||
  // SharePoint sign-in has its own checks (state cookie, one-time code, session).
  path.startsWith('/auth/') ||
  (method === 'GET' && path === '/jsonDocument'.toLowerCase()) ||
  // Services post their logs with their own token (requireIngestToken).
  (method === 'POST' && path === '/diagnostics/logs');

const first = (...values: unknown[]): string => {
  const found = values.find((value) => typeof value === 'string' && value.trim());
  return found ? (found as string).trim() : '';
};

const authorization = (token: string): string => {
  const bearer = /^bearer[:\s]+(.+)$/i.exec(token)?.[1]?.trim();
  if (bearer) return `Bearer ${bearer}`;
  if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return `Bearer ${token}`;
  return `Basic ${Buffer.from(`:${token}`).toString('base64')}`;
};

/** Favourites are kept by TFS identity id; SharePoint settings and issue resolutions by display name. */
const bindCallerIdentity = (req: Request, path: string, user: AdoUser): void => {
  const set = (target: any, value: string) => {
    if (target) target.userId = value;
  };
  if (path === '/database/getfavorites') set(req.query, user.id);
  if (path === '/database/createfavorite') set(req.body, user.id);
  if (path.startsWith('/sharepoint/')) {
    req.headers['x-user-id'] = user.displayName;
    if (req.body?.userId !== undefined) set(req.body, user.displayName);
  }
  if (path.startsWith('/diagnostics/issues/')) req.headers['x-user-id'] = user.displayName; // IssueController's resolvedBy
};

export async function requireAdoUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const path = req.path.toLowerCase().replace(/\/+$/, '') || '/';
  if (req.method === 'OPTIONS' || isOpen(req.method, path)) return next();
  if (req.method === 'GET' && hasValidSignature(req.originalUrl)) return next();

  const orgUrl = first(req.headers['x-ado-org-url'], req.body?.tfsCollectionUri, req.body?.orgUrl);
  const token = first(req.headers['x-ado-pat'], req.body?.PAT, req.body?.token);
  const refuse = (status: number, message: string): void => {
    res.status(status).json({ message });
  };
  if (!orgUrl || !token) return refuse(401, 'Sign in to Azure DevOps to use DocGen.');
  if (!isAllowedOrgUrl(orgUrl)) {
    logger.warn(`Refused a server address that is not listed in ADO_ALLOWED_ORG_URLS (${req.path})`);
    return refuse(403, 'This Azure DevOps server address is not allowed by the DocGen configuration.');
  }

  const collection = orgUrl.replace(/\/+$/, '');
  const key = createHash('sha256').update(`${collection}\n${token}`).digest('hex');
  let known = seen.get(key);
  if (!known || known.until <= Date.now()) {
    try {
      const { data } = await axios.get(`${collection}/_apis/connectionData`, {
        headers: { Authorization: authorization(token), 'X-TFS-FedAuthRedirect': 'Suppress' },
        maxRedirects: 0,
        timeout: 20000,
      });
      const found = data?.authenticatedUser;
      if (!found?.id || found.id === ANONYMOUS_ID) return refuse(401, 'Azure DevOps did not accept the token.');
      const displayName = found.customDisplayName || found.providerDisplayName || '';
      known = { user: { id: found.id, displayName }, until: Date.now() + REMEMBER_MS };
      if (seen.size >= REMEMBER_MAX) seen.clear();
      seen.set(key, known);
    } catch (error: any) {
      const status = error?.response?.status;
      if (status && status < 500) return refuse(401, 'Azure DevOps did not accept the token.');
      logger.error(`Could not check a token with Azure DevOps: ${error?.code || status || error?.message}`);
      return refuse(503, 'Azure DevOps could not be reached to check your sign-in.');
    }
  }
  bindCallerIdentity(req, path, known.user);
  res.locals.adoUser = known.user;
  next();
}
