// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { DEFAULT_QUICK_ENTRIES } from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { QuickEntriesSettingsScreen } from '../QuickEntriesSettingsScreen';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useRouter: () => ({ back: mockBack }),
}));

const t = i18n.t.bind(i18n);

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QuickEntriesSettingsScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useLayoutPreferencesStore.setState({ quickEntries: [...DEFAULT_QUICK_ENTRIES] });
});

describe('QuickEntriesSettingsScreen', () => {
  it('previews and saves the selected quick entries', () => {
    renderScreen();

    expect(screen.getByTestId('quick-entries-preview')).toHaveTextContent(/4 个入口/);
    fireEvent(screen.getByTestId('quick-option-website'), 'valueChange', false);
    fireEvent.press(screen.getByTestId('quick-entries-save'));

    expect(useLayoutPreferencesStore.getState().quickEntries).toEqual(['logs', 'tasks', 'toolbox']);
    expect(mockBack).toHaveBeenCalled();
  });

  it('requires at least one quick entry', () => {
    useLayoutPreferencesStore.setState({ quickEntries: ['apps'] });
    renderScreen();

    expect(screen.getByTestId('quick-option-apps')).toHaveProp('disabled', true);
    expect(screen.getByText(t('settings.quickEntries.atLeastOne'))).toBeOnTheScreen();
  });

  it('keeps the overview quick entries on one row of at most four', () => {
    renderScreen();
    fireEvent(screen.getByTestId('quick-option-apps'), 'valueChange', true);

    expect(screen.getByTestId('quick-option-apps')).toHaveProp('disabled', true);
    expect(screen.getByText(t('settings.quickEntries.maxHelp', { count: 4 }))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('quick-entries-save'));
    expect(useLayoutPreferencesStore.getState().quickEntries).toEqual([
      'website',
      'logs',
      'tasks',
      'toolbox',
    ]);
  });

  it('restores defaults only in the draft until saved', () => {
    useLayoutPreferencesStore.setState({ quickEntries: ['website'] });
    renderScreen();

    fireEvent.press(screen.getByTestId('quick-entries-reset'));

    expect(useLayoutPreferencesStore.getState().quickEntries).toEqual(['website']);
    expect(screen.getByTestId('quick-entries-preview')).toHaveTextContent(/4 个入口/);
  });
});
