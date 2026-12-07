// i18n-allow-cjk-file -- fixtures exercise classification and bubble copy.
import { screen } from '@testing-library/react-native';

import { MODES, renderWithTheme } from '@/core/ui/__tests__/helpers';

import { ChatBubble } from '../ChatBubble';

describe.each(MODES)('%s mode', (mode) => {
  it('renders assistant tool calls, sources and truncation', () => {
    renderWithTheme(
      <ChatBubble
        role="assistant"
        sources={['实例 A · 2026-12-01 21:00 · 只读']}
        testID="bubble"
        text="CPU 负载正常。"
        time="21:00"
        toolCalls={[
          { name: 'system_status', state: 'success', stateLabel: '成功' },
          {
            name: 'website_list',
            params: 'page=1',
            state: 'read-only',
            stateLabel: '只读',
          },
        ]}
        truncatedLabel="已截断"
      />,
      mode,
    );

    expect(screen.getByTestId('bubble-tool-0')).toBeTruthy();
    expect(screen.getByText('CPU 负载正常。')).toBeTruthy();
    expect(screen.getByText('已截断')).toBeTruthy();
  });

  it('renders a user bubble without tool calls', () => {
    renderWithTheme(
      <ChatBubble role="user" testID="bubble" text="服务器现在负载高吗？" />,
      mode,
    );

    expect(screen.getByText('服务器现在负载高吗？')).toBeTruthy();
    expect(screen.queryByTestId('bubble-tool-0')).toBeNull();
  });
});
