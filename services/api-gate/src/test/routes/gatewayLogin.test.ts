import request from 'supertest';
import axios from 'axios';
import App from '../../app';
import { requireAdoUser, resetAdoUserCache } from '../../helpers/auth/requireAdoUser';
import { signPath } from '../../helpers/auth/signedLinks';

// Only the one call the login makes is replaced.
const get = jest.spyOn(axios, 'get') as unknown as jest.Mock;

const ORG = 'https://tfs.example/tfs/Collection';
const me = { data: { authenticatedUser: { id: 'user-guid', providerDisplayName: 'Jane Doe' } } };
const headers = { 'X-Ado-Org-Url': ORG, 'X-Ado-PAT': 'pat' };

describe('the gateway checks who is calling', () => {
  beforeAll(() => (process.env.SESSION_SECRET = 'test-only-test-only-test-only-test-only'));
  beforeEach(() => {
    process.env.ADO_ALLOWED_ORG_URLS = ORG;
    resetAdoUserCache();
    get.mockReset().mockResolvedValue(me);
  });

  it.each([
    ['get', '/minio/bucketFileList/templates'],
    ['post', '/jsonDocument/create'],
    ['delete', '/minio/files/deleteFile/templates/p/etag'],
    ['get', '/dataBase/getFavorites'],
    ['get', '/diagnostics/overview'],
    ['get', '/MINIO/download/templates/a.docx/'],
    ['post', '/links/sign'],
  ])('refuses %s %s without credentials', async (method, path) => {
    expect((await (request(new App().app) as any)[method](path)).status).toBe(401);
    expect(get).not.toHaveBeenCalled();
  });

  it('refuses a server that is not listed, without calling it', async () => {
    const res = await request(new App().app).get('/dataBase/getFavorites').set({ ...headers, 'X-Ado-Org-Url': 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    ['a rejected token', () => get.mockRejectedValue({ response: { status: 401 } }), 401],
    ['an anonymous answer', () => get.mockResolvedValue({ data: { authenticatedUser: { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' } } }), 401],
    ['a sign-in page', () => get.mockResolvedValue({ data: '<html>' }), 401],
    ['TFS being unreachable', () => get.mockRejectedValue(new Error('ECONNREFUSED')), 503],
  ])('refuses %s', async (_name, arrange, status) => {
    arrange();
    expect((await request(new App().app).get('/minio/bucketFileList/templates').set(headers)).status).toBe(status);
  });

  it('lets a TFS user in, asking TFS once per token', async () => {
    const app = new App().app;
    const first = await request(app).post('/links/sign').set(headers).send({ paths: [] });
    await request(app).post('/links/sign').set(headers).send({ paths: [] });
    expect(first.status).toBe(200);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toBe(`${ORG}/_apis/connectionData`);
  });

  it('accepts the credentials a pipeline sends in the body', async () => {
    const res = await request(new App().app).post('/links/sign').send({ tfsCollectionUri: ORG + '/', PAT: 'aaa.bbb.ccc', paths: [] });
    expect(res.status).toBe(200);
    expect(get.mock.calls[0][1].headers.Authorization).toBe('Bearer aaa.bbb.ccc');
  });

  it.each(['/health', '/jsonDocument'])('leaves %s open', async (path) => {
    expect((await request(new App().app).get(path)).status).not.toBe(401);
  });

  it('hands out links that work without headers, only for that file and only until they expire', async () => {
    const app = new App().app;
    const res = await request(app)
      .post('/links/sign')
      .set(headers)
      .send({ paths: ['/minio/download/templates/my%20file.docx', '/dataBase/getFavorites'] });
    const signed = res.body.links['/minio/download/templates/my%20file.docx'];
    expect(res.body.links['/dataBase/getFavorites']).toBeUndefined();
    expect(signed).toContain('sig=');
    expect((await request(app).get(signed)).status).not.toBe(401);
    expect((await request(app).get(signed.replace('my%20file', 'other'))).status).toBe(401);
    expect((await request(app).get(signPath('/minio/download/templates/a.docx', Date.now() - 1000))).status).toBe(401);
    expect((await request(app).delete(signed)).status).toBe(401);
  });
});

describe('the user is who Azure DevOps says, not who the request says', () => {
  const run = async (method: string, path: string, extra: object = {}) => {
    const req: any = { method, path, originalUrl: path, headers: { 'x-ado-org-url': ORG, 'x-ado-pat': 'pat', 'x-user-id': 'Someone Else' }, query: { userId: 'other-guid' }, body: { userId: 'other-guid' }, ...extra };
    const res: any = { locals: {}, status: jest.fn().mockReturnThis(), json: jest.fn() };
    await requireAdoUser(req, res, jest.fn());
    return req;
  };
  beforeEach(() => {
    process.env.ADO_ALLOWED_ORG_URLS = ORG;
    resetAdoUserCache();
    get.mockReset().mockResolvedValue(me);
  });

  it('for favourites, which are kept by TFS identity id', async () => {
    expect((await run('GET', '/dataBase/getFavorites')).query.userId).toBe('user-guid');
    expect((await run('POST', '/dataBase/createFavorite')).body.userId).toBe('user-guid');
  });

  it('for SharePoint settings and resolved issues, which are kept by display name', async () => {
    const config = await run('POST', '/sharepoint/config');
    expect(config.body.userId).toBe('Jane Doe');
    expect(config.headers['x-user-id']).toBe('Jane Doe');
    expect((await run('POST', '/diagnostics/issues/1/resolve')).headers['x-user-id']).toBe('Jane Doe');
  });
});
