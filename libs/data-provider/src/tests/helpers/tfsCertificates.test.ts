import { TFSServices } from '../../helpers/tfs';

describe('connections to Azure DevOps', () => {
  it('check the server certificate', () => {
    const agent = (TFSServices as any).axiosInstance.defaults.httpsAgent;
    expect(agent).toBeDefined();
    expect(agent.options.rejectUnauthorized).not.toBe(false);
  });
});
