// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { fetchCronAlertChannels } from '../alerts';

function sessionMock(responder: (path: string) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request.path)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

describe('fetchCronAlertChannels', () => {
  it('posts /alert/config/info and keeps enabled non-common channels', async () => {
    const session = sessionMock(() =>
      ok([
        { id: 1, status: 'Enable', title: '邮件', type: 'email' },
        { id: 2, status: 'Disable', title: '短信', type: 'sms' },
        { id: 3, status: 'Enable', title: '通用', type: 'common' },
      ]),
    );

    expect(await fetchCronAlertChannels(session)).toEqual([
      { id: 1, title: '邮件', type: 'email' },
    ]);
    expect(session.request).toHaveBeenCalledWith({
      body: { excludeTypes: [] },
      method: 'POST',
      path: '/alert/config/info',
    });
  });

  it('throws a PanelRequestError when the panel refuses the call', async () => {
    const session = sessionMock(() => ({
      error: { kind: 'business', message: 'not supported', retryable: false },
      ok: false as const,
    }));

    await expect(fetchCronAlertChannels(session)).rejects.toBeInstanceOf(PanelRequestError);
  });
});
