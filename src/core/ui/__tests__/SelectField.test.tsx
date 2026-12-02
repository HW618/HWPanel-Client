// i18n-allow-cjk-file -- test labels mirror the dropdown contract.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, useThemeStore } from '@/core/theme';

import { METRICS } from './helpers';
import { SelectField } from '../SelectField';

describe('SelectField', () => {
  it('opens the ordered options and reports the selected value', () => {
    useThemeStore.setState({ mode: 'light' });
    const onChange = jest.fn();
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <SelectField
            label="运行用户"
            onChange={onChange}
            options={[
              { label: 'root', value: 'root' },
              { label: 'deploy', value: 'deploy' },
            ]}
            testID="user-select"
            value="root"
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    fireEvent.press(screen.getByTestId('user-select'));
    fireEvent.press(screen.getByTestId('user-select-option-deploy'));

    expect(onChange).toHaveBeenCalledWith('deploy');
  });
});
