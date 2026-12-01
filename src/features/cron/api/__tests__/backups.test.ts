import type { PanelSession } from '@/core/auth/PanelSession';

import { fetchBackupTargets } from '../backups';

describe('backup targets API', () => {
  it('reads existing targets and drops credentials', async () => {
    const session = {
      request: jest.fn(async () => ({
        data: {
          items: [
            {
              accessKey: 'secret',
              backupPath: '/opt/1panel/backup',
              credential: 'secret',
              id: 1,
              name: 'localhost',
              type: 'LOCAL',
            },
          ],
          total: 1,
        },
        ok: true as const,
      })),
    } as unknown as PanelSession & { request: jest.Mock };

    await expect(fetchBackupTargets(session)).resolves.toEqual([
      { backupPath: '/opt/1panel/backup', id: 1, name: 'localhost', type: 'LOCAL' },
    ]);
    expect(session.request).toHaveBeenCalledWith({
      body: { page: 1, pageSize: 50 },
      method: 'POST',
      path: '/backups/search',
    });
  });
});
