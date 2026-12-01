// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent } from '@testing-library/react-native';

import { i18n } from '@/core/i18n';
import { renderWithTheme } from '@/core/ui/__tests__/helpers';

import { HistorySection } from '../HistorySection';

const t = i18n.t.bind(i18n);
const series = {
  points: [
    { at: Date.parse('2026-11-30T18:15:00+08:00'), value: 20 },
    { at: Date.parse('2026-11-30T18:20:00+08:00'), value: 60 },
  ],
  unit: 'percent' as const,
};

describe('HistorySection', () => {
  it('renders the three ranges and emits the picked one', () => {
    const onChangeRange = jest.fn();
    const { getByText } = renderWithTheme(
      <HistorySection
        onChangeRange={onChangeRange}
        range="1h"
        series={series}
        status="ready"
        width={300}
      />,
    );

    expect(getByText(t('metrics.trend.title'))).toBeTruthy();
    expect(getByText(t('metrics.trend.ranges.1h'))).toBeTruthy();
    fireEvent.press(getByText(t('metrics.trend.ranges.6h')));
    expect(onChangeRange).toHaveBeenCalledWith('6h');
  });

  it('draws the chart when the range has samples', () => {
    const { getByTestId } = renderWithTheme(
      <HistorySection
        onChangeRange={jest.fn()}
        range="1h"
        series={series}
        status="ready"
        width={300}
      />,
    );

    expect(getByTestId('trend-chart')).toBeTruthy();
  });

  it('explains when monitoring history is disabled on the panel', () => {
    const { getByText, queryByTestId } = renderWithTheme(
      <HistorySection
        onChangeRange={jest.fn()}
        range="1h"
        series={{ points: [], unit: 'percent' }}
        status="disabled"
        width={300}
      />,
    );

    expect(getByText(t('metrics.history.disabledTitle'))).toBeTruthy();
    expect(queryByTestId('trend-chart')).toBeNull();
  });

  it('explains an empty but enabled range', () => {
    const { getByTestId, getByText, queryByTestId } = renderWithTheme(
      <HistorySection
        onChangeRange={jest.fn()}
        range="24h"
        series={{ points: [], unit: 'percent' }}
        status="ready"
        width={300}
      />,
    );

    expect(getByTestId('history-empty')).toBeTruthy();
    expect(getByText(t('metrics.history.emptyTitle'))).toBeTruthy();
    expect(queryByTestId('history-error')).toBeNull();
    expect(queryByTestId('history-disabled')).toBeNull();
    expect(queryByTestId('history-loading')).toBeNull();
  });

  it('shows loading skeletons while the initial history request is in flight', () => {
    const { getByTestId, queryByTestId } = renderWithTheme(
      <HistorySection onChangeRange={jest.fn()} range="1h" status="loading" width={300} />,
    );

    expect(getByTestId('history-loading')).toBeTruthy();
    expect(queryByTestId('history-error')).toBeNull();
    expect(queryByTestId('history-empty')).toBeNull();
    expect(queryByTestId('history-disabled')).toBeNull();
    expect(queryByTestId('trend-chart')).toBeNull();
  });

  it('shows a retryable error state distinct from empty, disabled and loading', () => {
    const onRetry = jest.fn();
    const { getByTestId, getByText, queryByTestId } = renderWithTheme(
      <HistorySection
        errorMessage={t('errors.timeout')}
        onChangeRange={jest.fn()}
        onRetry={onRetry}
        range="1h"
        status="error"
        width={300}
      />,
    );

    expect(getByTestId('history-error')).toBeTruthy();
    expect(getByText(t('metrics.history.errorTitle'))).toBeTruthy();
    expect(getByText(t('errors.timeout'))).toBeTruthy();
    expect(queryByTestId('history-loading')).toBeNull();
    expect(queryByTestId('history-empty')).toBeNull();
    expect(queryByTestId('history-disabled')).toBeNull();
    expect(queryByTestId('trend-chart')).toBeNull();

    fireEvent.press(getByText(t('metrics.history.retry')));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default history error body when no error message is supplied', () => {
    const { getByText } = renderWithTheme(
      <HistorySection
        onChangeRange={jest.fn()}
        onRetry={jest.fn()}
        range="1h"
        status="error"
        width={300}
      />,
    );

    expect(getByText(t('metrics.history.errorBody'))).toBeTruthy();
  });
});
