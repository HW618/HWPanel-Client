import * as registryApi from '@/features/servers/api/serverRegistry';

import { buildOnePanelMcpConfig, formatOnePanelMcpConfig, loadOnePanelMcpConnection } from '../mcp';

jest.mock('@/features/servers/api/serverRegistry', () => ({
  getServer: jest.fn(),
  loadServerSecrets: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockLoadSecrets = registryApi.loadServerSecrets as jest.Mock;

describe('1panel-mcp configuration', () => {
  it('loads the current panel URL and API key from the server registry and vault', async () => {
    mockGetServer.mockResolvedValue({
      endpoint: 'https://panel.example.com:8443',
      id: 'srv-1',
    });
    mockLoadSecrets.mockResolvedValue({ apiKey: 'secret-api-key' });

    await expect(loadOnePanelMcpConnection('srv-1')).resolves.toEqual({
      host: 'https://panel.example.com:8443',
      token: 'secret-api-key',
    });
  });

  it('uses the official 1panel-mcp stdio fields and masks the key by default', () => {
    const config = buildOnePanelMcpConfig({
      host: 'https://panel.example.com:8443',
      token: 'secret-api-key',
    });

    expect(config).toEqual({
      command: 'mcp-1panel',
      env: {
        PANEL_ACCESS_TOKEN: 'secret-api-key',
        PANEL_HOST: 'https://panel.example.com:8443',
      },
    });

    const masked = formatOnePanelMcpConfig(config, true);
    expect(masked).toContain('"1panel-mcp"');
    expect(masked).toContain('"PANEL_HOST": "https://panel.example.com:8443"');
    expect(masked).not.toContain('secret-api-key');

    expect(formatOnePanelMcpConfig(config, false)).toContain('secret-api-key');
  });
});
