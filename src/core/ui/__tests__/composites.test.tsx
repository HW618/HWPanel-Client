import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { processColor, Text } from 'react-native';

import { themes } from '@/core/theme';

import { BottomSheet } from '../BottomSheet';
import { EmptyState } from '../EmptyState';
import { ErrorState } from '../ErrorState';
import { KeyValueCard } from '../KeyValueCard';
import { MiniProgressBar } from '../MiniProgressBar';
import { RingGauge } from '../RingGauge';
import { Skeleton } from '../Skeleton';
import { Toast } from '../Toast';
import { MODES, renderWithTheme } from './helpers';

const light = themes.light;

/** react-native-svg normalizes color props to `{ type, payload }`. */
function normalizedColor(value: unknown): unknown {
  if (value && typeof value === 'object' && 'payload' in value) {
    return (value as { payload: unknown }).payload;
  }
  return value;
}

const samples: readonly (readonly [string, ReactElement])[] = [
  ['RingGauge', <RingGauge key="ring" percent={50} dimension="cpu" label="CPU" />],
  ['MiniProgressBar', <MiniProgressBar key="bar" percent={50} />],
  ['KeyValueCard', <KeyValueCard key="kv" rows={[{ label: 'Host', value: 'node-1' }]} />],
  ['Skeleton', <Skeleton key="skeleton" />],
  [
    'EmptyState',
    <EmptyState
      key="empty"
      title="No servers"
      description="Add one"
      actionLabel="Add"
      onAction={() => {}}
    />,
  ],
  [
    'ErrorState',
    <ErrorState
      key="error"
      title="Offline"
      message="Network unreachable"
      actionLabel="Retry"
      onAction={() => {}}
    />,
  ],
  ['Toast', <Toast key="toast" message="Saved" tone="success" />],
  [
    'BottomSheet',
    <BottomSheet key="sheet" visible onClose={() => {}} title="Switch server">
      <Text>body</Text>
    </BottomSheet>,
  ],
];

describe.each(MODES)('%s mode', (mode) => {
  it.each(samples)('renders %s', (_name, element) => {
    expect(renderWithTheme(element, mode).toJSON()).toBeTruthy();
  });
});

describe('RingGauge', () => {
  it.each([
    [69.9, light.color['chart.cpu']],
    [70, light.color['status.warning']],
    [89.9, light.color['status.warning']],
    [90, light.color['status.danger']],
  ] as const)('colors %p with the expected threshold token', (percent, expected) => {
    renderWithTheme(<RingGauge dimension="cpu" label="CPU" percent={percent} testID="gauge" />);

    expect(normalizedColor(screen.getByTestId('gauge-progress').props.stroke)).toBe(
      processColor(expected),
    );
  });

  it('renders the rounded percentage', () => {
    renderWithTheme(<RingGauge dimension="cpu" label="CPU" percent={42.6} />);

    expect(screen.getByText('43%')).toBeOnTheScreen();
  });

  it('keeps the dimension label below the ring instead of inside it', () => {
    renderWithTheme(
      <RingGauge detail="avail" dimension="cpu" label="CPU" percent={42.6} testID="gauge" />,
    );

    expect(screen.getByTestId('gauge-ring')).not.toContainElement(screen.getByText('CPU'));
    expect(screen.getByTestId('gauge-ring')).toContainElement(screen.getByText('avail'));
    expect(screen.getByTestId('gauge')).toContainElement(screen.getByText('CPU'));
  });
});

describe('MiniProgressBar', () => {
  it('fills to the percentage with the threshold color', () => {
    renderWithTheme(<MiniProgressBar dimension="memory" percent={75} testID="bar" />);

    expect(screen.getByTestId('bar-fill')).toHaveStyle({
      backgroundColor: light.color['status.warning'],
      width: '75%',
    });
  });

  it('clamps values above 100 percent', () => {
    renderWithTheme(<MiniProgressBar percent={120} testID="bar" />);

    expect(screen.getByTestId('bar-fill')).toHaveStyle({ width: '100%' });
  });
});

describe('KeyValueCard', () => {
  it('renders labels, values and monospace values', () => {
    renderWithTheme(
      <KeyValueCard
        title="Container"
        rows={[
          { label: 'Name', value: 'nginx' },
          { label: 'ID', value: 'abc123', mono: true },
        ]}
      />,
    );

    expect(screen.getByText('Container')).toBeOnTheScreen();
    expect(screen.getByText('Name')).toBeOnTheScreen();
    expect(screen.getByText('nginx')).toBeOnTheScreen();
    expect(screen.getByText('abc123')).toHaveStyle({
      fontFamily: light.typography.code.fontFamily,
    });
  });
});

describe('EmptyState', () => {
  it('fires the primary action', () => {
    const onAction = jest.fn();
    renderWithTheme(<EmptyState title="No servers" actionLabel="Add server" onAction={onAction} />);

    fireEvent.press(screen.getByLabelText('Add server'));

    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('ErrorState', () => {
  it('fires the primary and secondary actions', () => {
    const onAction = jest.fn();
    const onSecondary = jest.fn();
    renderWithTheme(
      <ErrorState
        actionLabel="Retry"
        message="Network unreachable"
        onAction={onAction}
        onSecondary={onSecondary}
        secondaryLabel="Check settings"
        title="Offline"
      />,
    );

    fireEvent.press(screen.getByLabelText('Retry'));
    fireEvent.press(screen.getByLabelText('Check settings'));

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });
});

describe('Toast', () => {
  it('renders the message when visible', () => {
    renderWithTheme(<Toast message="Saved" tone="success" testID="toast" />);

    expect(screen.getByTestId('toast')).toBeOnTheScreen();
    expect(screen.getByText('Saved')).toBeOnTheScreen();
  });

  it('renders nothing when hidden', () => {
    renderWithTheme(<Toast message="Saved" testID="toast" visible={false} />);

    expect(screen.queryByTestId('toast')).toBeNull();
  });
});

describe('BottomSheet', () => {
  it('renders title and body when visible', () => {
    renderWithTheme(
      <BottomSheet title="Switch server" visible onClose={() => {}}>
        <Text>body</Text>
      </BottomSheet>,
    );

    expect(screen.getByText('Switch server')).toBeOnTheScreen();
    expect(screen.getByText('body')).toBeOnTheScreen();
  });

  it('closes when the overlay is pressed', () => {
    const onClose = jest.fn();
    renderWithTheme(
      <BottomSheet onClose={onClose} testID="sheet" visible>
        <Text>body</Text>
      </BottomSheet>,
    );

    fireEvent.press(screen.getByTestId('sheet-overlay'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when hidden', () => {
    renderWithTheme(
      <BottomSheet onClose={() => {}} testID="sheet" title="Hidden" visible={false}>
        <Text>body</Text>
      </BottomSheet>,
    );

    expect(screen.queryByText('Hidden')).toBeNull();
  });
});
