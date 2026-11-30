// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent } from '@testing-library/react-native';

import { themes } from '@/core/theme';
import { renderWithTheme } from '@/core/ui/__tests__/helpers';

import { PillTabs } from '../PillTabs';
import { TrendChart } from '../TrendChart';

const COLOR = themes.light.color['chart.cpu'];

const points = [
  { at: Date.parse('2026-11-30T18:15:00+08:00'), value: 0 },
  { at: Date.parse('2026-11-30T18:20:00+08:00'), value: 50 },
  { at: Date.parse('2026-11-30T18:25:00+08:00'), value: 90 },
];

describe('PillTabs', () => {
  it('renders every option and emits the selected value', () => {
    const onChange = jest.fn();
    const { getByText } = renderWithTheme(
      <PillTabs
        onChange={onChange}
        options={[
          { label: 'CPU', value: 'cpu' },
          { label: '内存', value: 'memory' },
        ]}
        value="cpu"
      />,
    );

    expect(getByText('CPU')).toBeTruthy();
    fireEvent.press(getByText('内存'));
    expect(onChange).toHaveBeenCalledWith('memory');
  });

  it('does not re-emit the active tab', () => {
    const onChange = jest.fn();
    const { getByText } = renderWithTheme(
      <PillTabs onChange={onChange} options={[{ label: 'CPU', value: 'cpu' }]} value="cpu" />,
    );

    fireEvent.press(getByText('CPU'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('TrendChart', () => {
  it('shows the nearest point value on touch', () => {
    const { getByTestId, getByText } = renderWithTheme(
      <TrendChart color={COLOR} height={120} points={points} unit="percent" width={300} />,
    );

    fireEvent(getByTestId('trend-touch'), 'responderGrant', {
      nativeEvent: { locationX: 150 },
    });

    expect(getByText('50%')).toBeTruthy();
  });

  it('formats byte rates for network history', () => {
    const { getByTestId, getByText } = renderWithTheme(
      <TrendChart
        color={COLOR}
        height={120}
        points={[
          { at: 0, value: 0 },
          { at: 1, value: 2048 },
        ]}
        unit="B/s"
        width={300}
      />,
    );

    fireEvent(getByTestId('trend-touch'), 'responderGrant', {
      nativeEvent: { locationX: 300 },
    });

    expect(getByText('2.0 KB/s')).toBeTruthy();
  });

  it('renders nothing but the frame without points', () => {
    const { queryByTestId } = renderWithTheme(
      <TrendChart color={COLOR} height={120} points={[]} unit="percent" width={300} />,
    );

    expect(queryByTestId('trend-touch')).toBeNull();
  });
});
