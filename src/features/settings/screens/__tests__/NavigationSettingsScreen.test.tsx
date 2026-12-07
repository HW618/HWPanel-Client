// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_NAV_TABS } from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { NavigationSettingsScreen } from '../NavigationSettingsScreen';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useRouter: () => ({ back: mockBack }),
}));

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <NavigationSettingsScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useLayoutPreferencesStore.setState({ navTabs: [...DEFAULT_NAV_TABS] });
});

describe('NavigationSettingsScreen', () => {
  it('keeps overview and settings fixed while optional pages are configurable', () => {
    renderScreen();

    expect(screen.getByTestId('navigation-fixed-pages')).toHaveTextContent(/概览/);
    expect(screen.getByTestId('navigation-fixed-pages')).toHaveTextContent(/设置/);
    expect(screen.queryByTestId('navigation-option-overview')).toBeNull();
    expect(screen.queryByTestId('navigation-option-settings')).toBeNull();
    expect(screen.getByTestId('navigation-option-containers')).toBeOnTheScreen();
    expect(screen.getByTestId('navigation-option-apps')).toBeOnTheScreen();
    expect(screen.getByTestId('navigation-option-tasks')).toBeOnTheScreen();
    expect(screen.getByTestId('navigation-option-website')).toBeOnTheScreen();
  });

  it('prevents adding a fourth optional page at the limit', () => {
    renderScreen();

    expect(screen.getByTestId('navigation-option-website')).toHaveProp('disabled', true);
    expect(screen.getByTestId('navigation-preview')).toHaveTextContent(/5 个选项卡/);
  });

  it('saves the selected tabs and returns', () => {
    useLayoutPreferencesStore.setState({ navTabs: ['containers'] });
    renderScreen();

    fireEvent(screen.getByTestId('navigation-option-apps'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('navigation-save'));

    expect(useLayoutPreferencesStore.getState().navTabs).toEqual(['containers', 'apps']);
    expect(mockBack).toHaveBeenCalled();
  });

  it('applies the overview/settings-only preset and saves it', () => {
    useLayoutPreferencesStore.setState({ navTabs: ['website'] });
    const { getByTestId } = renderScreen();

    fireEvent.press(getByTestId('navigation-preset-minimal'));
    expect(screen.getByTestId('navigation-preview')).toHaveTextContent(/2 个选项卡/);

    fireEvent.press(getByTestId('navigation-save'));
    expect(useLayoutPreferencesStore.getState().navTabs).toEqual([]);
    expect(mockBack).toHaveBeenCalled();
  });

  it('resets the draft to the product defaults without saving immediately', () => {
    useLayoutPreferencesStore.setState({ navTabs: ['website'] });
    renderScreen();

    fireEvent.press(screen.getByTestId('navigation-reset'));

    expect(useLayoutPreferencesStore.getState().navTabs).toEqual(['website']);
    expect(screen.getByTestId('navigation-preview')).toHaveTextContent(/5 个选项卡/);
  });
});
