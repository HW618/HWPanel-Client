import {
  API_KEY_HEADER,
  API_KEY_SIGNATURE_VERSION_HEADER,
  API_KEY_TIMESTAMP_HEADER,
} from '../apiKey';
import { createPanelTransport } from '../createPanelTransport';
import { openLogStream } from '../logStream';
import type { TransportRuntime } from '../nativeTransport';
import type { PanelEndpoint } from '../types';

jest.mock('../nativeTransport', () => ({
  nativeTransport: {},
}));

jest.mock('../logStream', () => ({
  openLogStream: jest.fn(),
}));

const mockOpen = openLogStream as jest.MockedFunction<typeof openLogStream>;

const ENDPOINT: PanelEndpoint = {
  allowSelfSigned: false,
  host: 'panel.example.com',
  port: 8443,
  scheme: 'https',
};

const runtime: TransportRuntime = {
  request: jest.fn(),
  setAllowSelfSigned: jest.fn(),
};

describe('PanelTransport.openLogStream', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  it('reuses the origin, query string and API-Key headers', async () => {
    const generator = (async function* () {
      yield 'line 1';
    })();
    mockOpen.mockResolvedValue(generator);

    const transport = createPanelTransport(ENDPOINT, {
      apiKey: 'api-key-value',
      authMode: 'api-key',
      runtime,
    });
    const controller = new AbortController();

    await transport.openLogStream({
      path: '/containers/search/log?container=web&tail=200&follow=false',
      signal: controller.signal,
    });

    expect(mockOpen).toHaveBeenCalledTimes(1);
    const [url, options] = mockOpen.mock.calls[0]!;
    expect(url).toBe(
      'https://panel.example.com:8443/api/v2/containers/search/log?container=web&tail=200&follow=false',
    );
    expect(options?.headers?.[API_KEY_HEADER]).toBeTruthy();
    expect(options?.headers?.[API_KEY_TIMESTAMP_HEADER]).toBeTruthy();
    expect(options?.headers?.[API_KEY_SIGNATURE_VERSION_HEADER]).toBe('v1');
    expect(options?.signal).toBe(controller.signal);
  });
});
