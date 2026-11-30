import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ThemeProvider, useAppTheme, useThemeStore } from '../index';
import { darkSemantic, lightSemantic } from '../tokens.generated';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));

const mockUseColorScheme = jest.requireMock<{ default: jest.Mock }>(
  'react-native/Libraries/Utilities/useColorScheme',
).default;

function Probe() {
  const theme = useAppTheme();
  return <Text testID="probe">{`${theme.mode}:${theme.color['bg.canvas']}`}</Text>;
}

function renderProbe() {
  return render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  mockUseColorScheme.mockReturnValue('light');
  useThemeStore.setState({ mode: 'system' });
});

describe('ThemeProvider', () => {
  it('follows the system scheme when the preference is system', () => {
    renderProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent(`light:${lightSemantic['bg.canvas']}`);
  });

  it('follows a dark system scheme', () => {
    mockUseColorScheme.mockReturnValue('dark');

    renderProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent(`dark:${darkSemantic['bg.canvas']}`);
  });

  it('applies an explicit preference immediately, overriding the system', () => {
    mockUseColorScheme.mockReturnValue('light');
    renderProbe();

    act(() => {
      useThemeStore.getState().setMode('dark');
    });

    expect(screen.getByTestId('probe')).toHaveTextContent(`dark:${darkSemantic['bg.canvas']}`);

    act(() => {
      useThemeStore.getState().setMode('light');
    });

    expect(screen.getByTestId('probe')).toHaveTextContent(`light:${lightSemantic['bg.canvas']}`);
  });

  it('lets an explicit light preference override a dark system', () => {
    mockUseColorScheme.mockReturnValue('dark');
    useThemeStore.setState({ mode: 'light' });

    renderProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent(`light:${lightSemantic['bg.canvas']}`);
  });

  it('requires a ThemeProvider', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow('ThemeProvider');

    consoleError.mockRestore();
  });
});
