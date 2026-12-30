import axios from 'axios';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../store/constants', () => ({ default: { jsonDocument_url: 'http://gateway:30001' } }));

import { setGatewayCredentials, signLinks } from './gatewayAuth';

const send = async (url, headers) => {
  const res = await axios.get(url, { headers, adapter: async (config) => ({ data: {}, status: 200, headers: {}, config }) });
  return res.config.headers;
};

describe('calls to the gateway', () => {
  afterEach(() => vi.restoreAllMocks());

  it('carry the signed-in user, and nothing else does', async () => {
    setGatewayCredentials('https://tfs.example/tfs/C/', 'secret');
    const headers = await send('http://gateway:30001/minio/bucketFileList/templates');
    expect(headers['X-Ado-Org-Url']).toBe('https://tfs.example/tfs/C/');
    expect(headers['X-Ado-PAT']).toBe('secret');
    for (const url of ['http://elsewhere/x', 'http://gateway:30001.evil.example/x']) {
      expect((await send(url))['X-Ado-PAT']).toBeUndefined();
    }
  });

  it('do not replace credentials a call brought itself', async () => {
    setGatewayCredentials('https://tfs.example/tfs/C/', 'secret');
    const headers = await send('http://gateway:30001/azure/user/profile', { 'X-Ado-PAT': 'being-tested' });
    expect(headers['X-Ado-PAT']).toBe('being-tested');
  });

  it('turns download links into signed ones', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { links: { '/minio/download/t/a.docx': '/minio/download/t/a.docx?exp=1&sig=s' } } });
    await expect(signLinks(['http://gateway:30001/minio/download/t/a.docx', 'http://elsewhere/b'])).resolves.toEqual([
      'http://gateway:30001/minio/download/t/a.docx?exp=1&sig=s',
      'http://elsewhere/b',
    ]);
    expect(post.mock.calls[0][1]).toEqual({ paths: ['/minio/download/t/a.docx'] });
  });

  it('leaves links as they are when signing fails', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('401'));
    await expect(signLinks(['http://gateway:30001/minio/download/t/a.docx'])).resolves.toEqual(['http://gateway:30001/minio/download/t/a.docx']);
  });
});
