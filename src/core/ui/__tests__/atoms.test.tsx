// i18n-allow-cjk-file -- the narrow-action fixture uses a four-character zh-CN label.
import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { themes } from '@/core/theme';

import { Button } from '../Button';
import { Card } from '../Card';
import { Checkbox } from '../Checkbox';
import { Chip } from '../Chip';
import { FilterChipRail } from '../FilterChipRail';
import { IconButton } from '../IconButton';
import { SearchPill } from '../SearchPill';
import { SegmentedControl } from '../SegmentedControl';
import { StatusChip } from '../StatusChip';
import { StatusDot } from '../StatusDot';
import { Switch } from '../Switch';
import { TextField } from '../TextField';
import { MODES, renderWithTheme } from './helpers';

const light = themes.light;

const segmentedOptions = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
];

const filterOptions = [
  { value: 'all', label: 'All' },
  { value: 'running', label: 'Running' },
];

const samples: readonly (readonly [string, ReactElement])[] = [
  ['Button', <Button key="button" label="Save" onPress={() => {}} />],
  [
    'Card',
    <Card key="card">
      <Text>content</Text>
    </Card>,
  ],
  ['StatusChip', <StatusChip key="status-chip" label="Running" tone="success" />],
  ['StatusDot', <StatusDot key="status-dot" tone="success" glow />],
  ['Chip', <Chip key="chip" label="All" selected onPress={() => {}} />],
  [
    'SegmentedControl',
    <SegmentedControl key="segmented" options={segmentedOptions} value="a" onChange={() => {}} />,
  ],
  [
    'SearchPill',
    <SearchPill key="search" value="" onChangeText={() => {}} placeholder="Search containers" />,
  ],
  [
    'FilterChipRail',
    <FilterChipRail key="filter-rail" options={filterOptions} value="all" onChange={() => {}} />,
  ],
  [
    'IconButton',
    <IconButton
      key="icon-button"
      icon={<Text>+</Text>}
      accessibilityLabel="Add"
      onPress={() => {}}
    />,
  ],
  ['Switch', <Switch key="switch" value={false} onValueChange={() => {}} />],
  ['Checkbox', <Checkbox key="checkbox" checked={false} onChange={() => {}} label="Force" />],
  ['TextField', <TextField key="text-field" label="Name" onChangeText={() => {}} value="" />],
];

describe.each(MODES)('%s mode', (mode) => {
  it.each(samples)('renders %s', (_name, element) => {
    expect(renderWithTheme(element, mode).toJSON()).toBeTruthy();
  });
});

describe('Button', () => {
  it('fires onPress', () => {
    const onPress = jest.fn();
    renderWithTheme(<Button label="Save" onPress={onPress} testID="button" />);

    fireEvent.press(screen.getByTestId('button'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire when disabled', () => {
    const onPress = jest.fn();
    renderWithTheme(<Button label="Save" onPress={onPress} disabled testID="button" />);

    fireEvent.press(screen.getByTestId('button'));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('button')).toBeDisabled();
  });

  it('shows loading and blocks presses while loading', () => {
    const onPress = jest.fn();
    renderWithTheme(<Button label="Save" onPress={onPress} loading testID="button" />);

    fireEvent.press(screen.getByTestId('button'));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('button-loading')).toBeTruthy();
  });

  it('keeps the label on a single line inside narrow action rows', () => {
    renderWithTheme(<Button label="运行日志" onPress={() => {}} testID="button" />);

    expect(screen.getByText('运行日志').props.numberOfLines).toBe(1);
  });
});

describe('Card', () => {
  it('fires onPress when interactive', () => {
    const onPress = jest.fn();
    renderWithTheme(
      <Card onPress={onPress} testID="card">
        <Text>content</Text>
      </Card>,
    );

    fireEvent.press(screen.getByTestId('card'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('StatusChip', () => {
  it('uses the tone background and text tokens', () => {
    renderWithTheme(<StatusChip label="OK" tone="success" testID="chip" />, 'light');

    expect(screen.getByTestId('chip')).toHaveStyle({
      backgroundColor: light.color['status.successBg'],
    });
    expect(screen.getByText('OK')).toHaveStyle({ color: light.color['status.successText'] });
  });
});

describe('SegmentedControl', () => {
  it('reports the pressed option and marks the current value selected', () => {
    const onChange = jest.fn();
    renderWithTheme(<SegmentedControl options={segmentedOptions} value="a" onChange={onChange} />);

    expect(screen.getByLabelText('Alpha')).toBeSelected();
    fireEvent.press(screen.getByLabelText('Beta'));

    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('SearchPill', () => {
  it('reports text changes', () => {
    const onChangeText = jest.fn();
    renderWithTheme(
      <SearchPill
        value=""
        onChangeText={onChangeText}
        placeholder="Search containers"
        testID="search"
      />,
    );

    fireEvent.changeText(screen.getByTestId('search'), 'nginx');

    expect(onChangeText).toHaveBeenCalledWith('nginx');
  });
});

describe('FilterChipRail', () => {
  it('reports the pressed filter', () => {
    const onChange = jest.fn();
    renderWithTheme(<FilterChipRail options={filterOptions} value="all" onChange={onChange} />);

    expect(screen.getByLabelText('All')).toBeSelected();
    fireEvent.press(screen.getByLabelText('Running'));

    expect(onChange).toHaveBeenCalledWith('running');
  });
});

describe('IconButton', () => {
  it('fires onPress and exposes its label', () => {
    const onPress = jest.fn();
    renderWithTheme(
      <IconButton icon={<Text>+</Text>} accessibilityLabel="Add" onPress={onPress} />,
    );

    fireEvent.press(screen.getByLabelText('Add'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Switch', () => {
  it('reports value changes', () => {
    const onValueChange = jest.fn();
    renderWithTheme(<Switch value={false} onValueChange={onValueChange} testID="switch" />);

    fireEvent(screen.getByTestId('switch'), 'valueChange', true);

    expect(onValueChange).toHaveBeenCalledWith(true);
  });
});

describe('Checkbox', () => {
  it('is unchecked by default and reports the next value', () => {
    const onChange = jest.fn();
    renderWithTheme(<Checkbox checked={false} onChange={onChange} label="Force delete" />);

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toBeChecked();

    fireEvent.press(checkbox);

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('renders the checked state', () => {
    renderWithTheme(<Checkbox checked onChange={() => {}} label="Force delete" />);

    expect(screen.getByRole('checkbox')).toBeChecked();
  });
});
