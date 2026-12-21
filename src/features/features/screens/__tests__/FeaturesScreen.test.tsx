// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { FeaturesScreen } from '../FeaturesScreen';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({ back: mockBack, navigate: mockNavigate, push: mockPush }),
}));

jest.mock('@/features/servers/hooks/useActiveServerId', () => ({
  useActiveServerId: () => 'srv-1',
}));

const t = i18n.t.bind(i18n);

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <FeaturesScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('FeaturesScreen', () => {
  it('lists every published feature by section', () => {
    renderScreen();

    expect(screen.getByText(t('features.title'))).toBeOnTheScreen();
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/网站/);
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/日志/);
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/计划任务/);
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/工具箱/);
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/磁盘清理/);
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/SSH/);
    expect(screen.getByTestId('features-section-base')).toHaveTextContent(/Fail2ban/);
    expect(screen.getByTestId('features-section-phase2')).toHaveTextContent(/AI/);
    expect(screen.getByTestId('features-section-phase2')).not.toHaveTextContent(/工具箱/);
  });

  it('opens a tab feature and a phase-2 feature with the active server', () => {
    renderScreen();

    fireEvent.press(screen.getByTestId('feature-website'));
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/(tabs)/website',
      params: { serverId: 'srv-1' },
    });

    fireEvent.press(screen.getByTestId('feature-toolbox'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/toolbox',
      params: { serverId: 'srv-1' },
    });

    fireEvent.press(screen.getByTestId('feature-diskClean'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/toolbox/disk-clean',
      params: { serverId: 'srv-1' },
    });

    fireEvent.press(screen.getByTestId('feature-fail2ban'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/toolbox/fail2ban',
      params: { serverId: 'srv-1' },
    });

    fireEvent.press(screen.getByTestId('feature-ai'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/ai',
      params: { serverId: 'srv-1' },
    });
  });

  it('returns to the overview from the header and the footer', () => {
    renderScreen();

    fireEvent.press(screen.getByTestId('features-back'));
    expect(mockBack).toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('features-overview'));
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/(tabs)/overview',
      params: { serverId: 'srv-1' },
    });
  });
});
