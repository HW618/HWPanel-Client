// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import {
  DEFAULT_OVERVIEW_MODULES,
  useLayoutPreferencesStore,
} from '@/core/preferences/layoutPreferences';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { OverviewSettingsScreen } from '../OverviewSettingsScreen';

const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useRouter: () => ({ navigate: mockNavigate }),
}));

const t = i18n.t.bind(i18n);

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <OverviewSettingsScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useLayoutPreferencesStore.setState({
    overviewMode: 'single',
    overviewModules: { ...DEFAULT_OVERVIEW_MODULES },
  });
});

describe('OverviewSettingsScreen', () => {
  it('configures the default view and single-panel modules', () => {
    renderScreen();

    expect(screen.getByTestId('overview-settings-title')).toHaveTextContent(
      t('settings.overviewPage.title'),
    );
    expect(screen.getByTestId('overview-module-host')).toHaveProp('value', true);
    expect(screen.getByTestId('overview-module-resources')).toHaveProp('value', true);
    expect(screen.getByTestId('overview-all-panel-settings')).toBeOnTheScreen();
  });

  it('saves the all-panels default and selected modules', () => {
    renderScreen();

    fireEvent.press(screen.getByTestId('overview-view-mode-all'));
    fireEvent(screen.getByTestId('overview-module-processes'), 'valueChange', false);
    fireEvent.press(screen.getByTestId('overview-settings-save'));

    expect(useLayoutPreferencesStore.getState().overviewMode).toBe('all');
    expect(useLayoutPreferencesStore.getState().overviewModules.processes).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/overview');
  });

  it('prevents saving when every single-panel module is hidden', () => {
    renderScreen();

    for (const key of Object.keys(DEFAULT_OVERVIEW_MODULES)) {
      fireEvent(screen.getByTestId(`overview-module-${key}`), 'valueChange', false);
    }

    expect(screen.getByText(t('settings.overviewPage.minModule'))).toBeOnTheScreen();
    expect(screen.getByTestId('overview-settings-save')).toBeDisabled();
  });

  it('keeps reset changes in the draft until save', () => {
    useLayoutPreferencesStore.setState({
      overviewMode: 'all',
      overviewModules: { ...DEFAULT_OVERVIEW_MODULES, alerts: false },
    });
    renderScreen();

    fireEvent.press(screen.getByTestId('overview-settings-reset'));

    expect(useLayoutPreferencesStore.getState().overviewMode).toBe('all');
    expect(useLayoutPreferencesStore.getState().overviewModules.alerts).toBe(false);
  });
});
