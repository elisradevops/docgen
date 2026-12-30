import axios from 'axios';
import { DocumentsGeneratorController } from '../../controllers/DocumentsGeneratorController';

jest.mock('axios');

const fromCaller = { ServiceUrl: 'http://evil.example', AwsAccessKeyId: 'theirs', AwsSecretAccessKey: 'theirs', Region: 'mars' };

describe('where documents are stored is decided by the server', () => {
  beforeEach(() => {
    process.env.MINIOSERVER = 'http://s3:9000';
    process.env.MINIO_ROOT_USER = 'server-user';
    process.env.MINIO_ROOT_PASSWORD = 'server-password';
    process.env.MINIO_REGION = 'server-region';
    process.env.dgContentControlUrl = 'http://cc';
  });

  it('ignores storage settings sent with a generation request', () => {
    const request: any = { uploadProperties: { bucketName: 'project', fileName: 'a.docx', ...fromCaller } };
    (new DocumentsGeneratorController() as any).applyUploadDefaults(request);
    expect(request.uploadProperties).toEqual({
      bucketName: 'project',
      fileName: 'a.docx',
      ServiceUrl: 'http://s3:9000',
      AwsAccessKeyId: 'server-user',
      AwsSecretAccessKey: 'server-password',
      Region: 'server-region',
    });
  });

  it('ignores them when validating external files', async () => {
    (axios.post as jest.Mock).mockResolvedValue({ data: {} });
    await new DocumentsGeneratorController().validateMewpExternalFiles({ body: { uploadProperties: fromCaller } } as any, {} as any);
    expect((axios.post as jest.Mock).mock.calls[0][1]).toEqual(
      expect.objectContaining({ minioEndPoint: 'http://s3:9000', minioAccessKey: 'server-user', minioSecretKey: 'server-password' })
    );
  });
});
