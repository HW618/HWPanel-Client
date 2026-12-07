import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { MODES, renderWithTheme } from './helpers';
import { Banner } from '../Banner';
import { FeatureRow } from '../FeatureRow';
import { FeatureTile } from '../FeatureTile';
import { FormField } from '../FormField';
import { SelectField } from '../SelectField';
import { TextField } from '../TextField';
import { Timeline } from '../Timeline';

const options = [
  { value: 'http', label: 'http' },
  { value: 'https', label: 'https' },
];

const samples: readonly (readonly [string, ReactElement])[] = [
  ['Banner', <Banner key="banner" message="Notice" title="Info" tone="info" />],
  [
    'Timeline',
    <Timeline
      key="timeline"
      items={[
        { state: 'done', title: 'Requested' },
        { state: 'active', title: 'Issuing' },
        { state: 'pending', title: 'Confirm' },
      ]}
    />,
  ],
  [
    'FormField',
    <FormField key="form-field" hint="Hint" label="Domain" required>
      <TextField label="Domain" onChangeText={() => {}} value="" />
    </FormField>,
  ],
  [
    'SelectField',
    <SelectField
      key="select"
      label="Protocol"
      onChange={() => {}}
      options={options}
      value="http"
    />,
  ],
  [
    'FeatureRow',
    <FeatureRow key="row" icon={<Text>i</Text>} onPress={() => {}} title="Websites" />,
  ],
  [
    'FeatureTile',
    <FeatureTile key="tile" icon={<Text>i</Text>} label="Logs" onPress={() => {}} />,
  ],
];

describe.each(MODES)('%s mode', (mode) => {
  it.each(samples)('renders %s', (_name, element) => {
    expect(renderWithTheme(element, mode).toJSON()).toBeTruthy();
  });
});

describe('Banner', () => {
  it('fires the action', () => {
    const onAction = jest.fn();
    renderWithTheme(
      <Banner
        actionLabel="Retry"
        message="Failed"
        onAction={onAction}
        testID="banner"
        tone="danger"
      />,
    );

    fireEvent.press(screen.getByTestId('banner-action'));

    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders a title above the message', () => {
    renderWithTheme(<Banner message="Body" testID="banner" title="Title" />);

    expect(screen.getByText('Title')).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });
});

describe('SelectField', () => {
  it('opens the sheet and reports the chosen value', () => {
    const onChange = jest.fn();
    renderWithTheme(
      <SelectField
        label="Protocol"
        onChange={onChange}
        options={options}
        testID="select"
        value="http"
      />,
    );

    fireEvent.press(screen.getByTestId('select-trigger'));
    fireEvent.press(screen.getByTestId('select-option-https'));

    expect(onChange).toHaveBeenCalledWith('https');
  });

  it('does not open while disabled', () => {
    renderWithTheme(
      <SelectField
        disabled
        label="Protocol"
        onChange={() => {}}
        options={options}
        testID="select"
        value="http"
      />,
    );

    fireEvent.press(screen.getByTestId('select-trigger'));

    expect(screen.queryByTestId('select-sheet')).toBeNull();
  });
});

describe('Timeline', () => {
  it('renders one dot per item', () => {
    renderWithTheme(
      <Timeline
        items={[
          { state: 'done', title: 'A' },
          { state: 'error', title: 'B' },
        ]}
        testID="timeline"
      />,
    );

    expect(screen.getByTestId('timeline-dot-0')).toBeTruthy();
    expect(screen.getByTestId('timeline-dot-1')).toBeTruthy();
  });
});

describe('FeatureRow', () => {
  it('is inert without a press handler', () => {
    renderWithTheme(<FeatureRow icon={<Text>i</Text>} testID="row" title="Websites" />);

    expect(screen.getByTestId('row')).toBeDisabled();
  });
});
