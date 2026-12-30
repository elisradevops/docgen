import http from 'http';
import { AddressInfo } from 'net';
import axios from 'axios';
import App from '../../app';

const ORG = 'https://tfs.example/tfs/Collection';

describe('calls to Azure DevOps', () => {
  let server: http.Server;
  let base: string;

  beforeAll((done) => {
    process.env.ADO_ALLOWED_ORG_URLS = ORG;
    server = new App().app.listen(0, () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });
  afterAll((done) => {
    delete process.env.ADO_ALLOWED_ORG_URLS;
    server.close(done);
  });

  it('check the server certificate', async () => {
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: { value: [] } });
    await fetch(`${base}/azure/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orgUrl: ORG, token: 'aaa.bbb.ccc' }),
    });
    const agent = get.mock.calls[0][1]?.httpsAgent;
    expect(agent).toBeDefined();
    expect(agent.options.rejectUnauthorized).not.toBe(false);
    get.mockRestore();
  });
});
