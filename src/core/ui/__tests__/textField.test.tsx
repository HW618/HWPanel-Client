// i18n-allow-cjk-file -- assertions exercise the zh-CN error catalogue.
import { fireEvent } from '@testing-library/react-native';

import { TextField } from '../TextField';
import { renderWithTheme } from './helpers';

describe('TextField', () => {
  it('renders label, hint and placeholder', () => {
    const { getByText, getByPlaceholderText } = renderWithTheme(
      <TextField
        hint="example hint"
        label="API-Key"
        onChangeText={() => undefined}
        placeholder="paste here"
        value=""
      />,
    );

    expect(getByText('API-Key')).toBeTruthy();
    expect(getByText('example hint')).toBeTruthy();
    expect(getByPlaceholderText('paste here')).toBeTruthy();
  });

  it('emits text changes', () => {
    const onChangeText = jest.fn();
    const { getByTestId } = renderWithTheme(
      <TextField label="Name" onChangeText={onChangeText} testID="name" value="" />,
    );

    fireEvent.changeText(getByTestId('name-input'), 'panel-a');
    expect(onChangeText).toHaveBeenCalledWith('panel-a');
  });

  it('toggles secure entry and exposes a localized label', () => {
    const { getByLabelText, getByTestId } = renderWithTheme(
      <TextField
        label="Password"
        onChangeText={() => undefined}
        secureTextEntry
        testID="password"
        value=""
      />,
    );

    expect(getByTestId('password-input').props.secureTextEntry).toBe(true);
    fireEvent.press(getByLabelText('显示'));
    expect(getByTestId('password-input').props.secureTextEntry).toBe(false);
    expect(getByLabelText('隐藏')).toBeTruthy();
  });

  it('shows a field error and disables editing when requested', () => {
    const { getByText, getByTestId } = renderWithTheme(
      <TextField
        editable={false}
        error="required"
        label="Name"
        onChangeText={() => undefined}
        testID="name"
        value=""
      />,
    );

    expect(getByText('required')).toBeTruthy();
    expect(getByTestId('name-input').props.editable).toBe(false);
  });
});
