import http from 'http';
import { AddressInfo } from 'net';
import App from '../../app';
import { isAllowedOrgUrl } from '../../utils/allowedOrgUrls';

const ALLOWED = 'https://tfs.example/tfs/Collection, https://tfs-short:8080/tfs/Collection/';

describe('isAllowedOrgUrl', () => {
  beforeEach(() => (process.env.ADO_ALLOWED_ORG_URLS = ALLOWED));
  afterEach(() => delete process.env.ADO_ALLOWED_ORG_URLS);

  it.each([
    'https://tfs.example/tfs/Collection',
    'https://tfs.example/tfs/Collection/',
    'HTTPS://TFS.EXAMPLE:443/tfs/collection',
    'https://tfs-short:8080/tfs/Collection',
  ])('accepts %s', (url) => expect(isAllowedOrgUrl(url)).toBe(true));

  it.each([
    'https://evil.example/tfs/Collection',
    'http://tfs.example/tfs/Collection',
    'https://tfs.example:8443/tfs/Collection',
    'https://tfs.example/tfs/Other',
    'https://tfs.example/tfs/Collection/../Other',
    'https://user@tfs.example/tfs/Collection',
    'https://tfs.example.evil.example/tfs/Collection',
    'https://tfs.example/tfs/Collection?x=1',
    'not a url',
    ['https://tfs.example/tfs/Collection'],
  ])('rejects %s', (url) => expect(isAllowedOrgUrl(url)).toBe(false));

  it('rejects everything when the setting is empty', () => {
    delete process.env.ADO_ALLOWED_ORG_URLS;
    expect(isAllowedOrgUrl('https://tfs.example/tfs/Collection')).toBe(false);
  });
});

describe('the app refuses a server address that is not allowed', () => {
  let server: http.Server;
  let base: string;

  beforeAll((done) => {
    process.env.ADO_ALLOWED_ORG_URLS = ALLOWED;
    server = new App().app.listen(0, () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });
  afterAll((done) => {
    delete process.env.ADO_ALLOWED_ORG_URLS;
    server.close(done);
  });

  it.each(['/azure/projects', '/generate-doc-template', '/azure/check-org-url'])(
    'answers 403 on %s without calling it',
    async (path) => {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgUrl: 'http://127.0.0.1:1/tfs/Fake', token: 't' }),
      });
      expect(response.status).toBe(403);
    }
  );
});
