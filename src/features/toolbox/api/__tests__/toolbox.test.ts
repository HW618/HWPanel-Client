// i18n-allow-cjk-file -- cleanup fixtures exercise panel-provided labels.
import type { PanelSession } from '@/core/auth/PanelSession';

import {
  fetchFail2banIps,
  fetchSshLogs,
  operateSsh,
  runCleanup,
  scanCleanup,
  updateFail2banIps,
} from '../toolbox';

function sessionMock(responder: (path: string) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request.path)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

describe('toolbox API', () => {
  it('scans and submits only the selected cleanup leaves', async () => {
    const session = sessionMock((path) =>
      path === '/toolbox/scan'
        ? ok({
            backupClean: [
              {
                children: [
                  {
                    canDelete: true,
                    id: 'old-upgrade',
                    name: '/opt/1panel/tmp/archives',
                    size: 1024,
                    type: 'old-upgrade',
                  },
                ],
                label: '旧版面板文件',
                name: 'upgrade',
                type: 'group',
              },
            ],
          })
        : ok(null),
    );

    await expect(scanCleanup(session)).resolves.toMatchObject({
      backupClean: [
        {
          children: [{ canDelete: true, type: 'old-upgrade' }],
          label: '旧版面板文件',
        },
      ],
    });

    await runCleanup(session, [
      { name: '/opt/1panel/tmp/archives', size: 1024, treeType: 'old-upgrade' },
    ]);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: [{ name: '/opt/1panel/tmp/archives', size: 1024, treeType: 'old-upgrade' }],
        method: 'POST',
        path: '/toolbox/clean',
        timeoutMs: 300_000,
      }),
    );
  });

  it('uses the official SSH log body and service operation', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date('2026-12-02T08:00:00.000Z'));
      const session = sessionMock((path) =>
        path === '/hosts/ssh/log' ? ok({ items: [] }) : ok(null),
      );

      await fetchSshLogs(session, 'Failed', 'root');
      expect(session.request).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            Status: 'Failed',
            endTime: '2026-12-02T08:00:00.000Z',
            info: 'root',
            page: 1,
            pageSize: 100,
            startTime: '2026-11-02T08:00:00.000Z',
          },
          path: '/hosts/ssh/log',
        }),
      );

      await operateSsh(session, 'stop');
      expect(session.request).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: { operation: 'stop' },
          path: '/hosts/ssh/operate',
        }),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('loads and saves Fail2ban blacklists with the official list names', async () => {
    const session = sessionMock((path) =>
      path === '/toolbox/fail2ban/search' ? ok(['192.0.2.10']) : ok(null),
    );

    await expect(fetchFail2banIps(session, 'banned')).resolves.toEqual(['192.0.2.10']);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { status: 'banned' },
        path: '/toolbox/fail2ban/search',
      }),
    );

    await updateFail2banIps(session, 'ignore', ['2001:db8::1']);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { ips: ['2001:db8::1'], operate: 'ignore' },
        path: '/toolbox/fail2ban/operate/sshd',
      }),
    );
  });
});
