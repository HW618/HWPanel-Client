// i18n-allow-cjk-file -- assertions exercise the zh-CN tab labels.
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BlurView } from 'expo-blur';
import { usePathname } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_NAV_TABS } from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { BLUR_INTENSITY } from '@/core/theme/blur';

import { AppTabBar } from '../AppTabBar';
import { METRICS } from './helpers';

jest.mock('expo-router', () => ({
  usePathname: jest.fn(),
}));

const mockUsePathname = usePathname as jest.Mock;

function props(): BottomTabBarProps {
  const routes = [
    { key: 'overview-key', name: 'overview' },
    { key: 'containers-key', name: 'containers' },
    { key: 'apps-key', name: 'apps' },
    { key: 'tasks-key', name: 'tasks' },
    { key: 'website-key', name: 'website' },
    { key: 'settings-key', name: 'settings' },
  ];
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented: false })),
    navigate: jest.fn(),
  };

  return {
    descriptors: {},
    insets: { bottom: 0, left: 0, right: 0, top: 0 },
    navigation,
    state: {
      history: [],
      index: 0,
      key: 'tabs',
      preloadedRouteKeys: [],
      routeNames: routes.map((route) => route.name),
      routes,
      stale: false,
      type: 'tab',
    },
  } as unknown as BottomTabBarProps;
}

function renderBar(barProps = props()) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <AppTabBar {...barProps} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  mockUsePathname.mockReturnValue('/overview');
  useLayoutPreferencesStore.setState({ navTabs: [...DEFAULT_NAV_TABS] });
  useThemeStore.setState({ mode: 'light' });
});

describe('AppTabBar', () => {
  it('renders fixed tabs plus the configured optional tabs', () => {
    renderBar();

    expect(screen.getByText('概览')).toBeOnTheScreen();
    expect(screen.getByText('容器')).toBeOnTheScreen();
    expect(screen.getByText('应用')).toBeOnTheScreen();
    expect(screen.getByText('任务')).toBeOnTheScreen();
    expect(screen.getByText('设置')).toBeOnTheScreen();
    expect(screen.queryByText('网站')).toBeNull();
  });

  it('shows a newly enabled feature page and hides it again', () => {
    useLayoutPreferencesStore.setState({ navTabs: ['website'] });
    renderBar();

    expect(screen.getByText('网站')).toBeOnTheScreen();
    expect(screen.queryByText('容器')).toBeNull();

    act(() => {
      useLayoutPreferencesStore.setState({ navTabs: ['apps'] });
    });

    expect(screen.getByText('应用')).toBeOnTheScreen();
    expect(screen.queryByText('网站')).toBeNull();
  });

  it('renders the glass tab bar with the calibrated blur', () => {
    renderBar();

    expect(screen.getByTestId('app-tab-bar')).toBeOnTheScreen();

    const blur = screen.UNSAFE_getByType(BlurView);
    expect(blur.props.intensity).toBe(BLUR_INTENSITY.tabBar);
    expect(blur.props.tint).toBe('light');
    expect(blur.props.experimentalBlurMethod).toBe('dimezisBlurView');
  });

  it('navigates to an unfocused tab and hides outside tab roots', () => {
    const barProps = props();
    const { unmount } = renderBar(barProps);

    fireEvent.press(screen.getByLabelText('应用'));

    expect(barProps.navigation.emit).toHaveBeenCalledWith({
      canPreventDefault: true,
      target: 'apps-key',
      type: 'tabPress',
    });
    expect(barProps.navigation.navigate).toHaveBeenCalledWith('apps');

    unmount();
    mockUsePathname.mockReturnValue('/containers/web');
    renderBar();
    expect(screen.queryByText('概览')).toBeNull();
  });
});
