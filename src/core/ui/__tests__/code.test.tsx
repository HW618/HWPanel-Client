import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { themes } from '@/core/theme';

import { LogStreamBox } from '../LogStreamBox';
import { MonospaceCodeEditor } from '../MonospaceCodeEditor';
import { MODES, renderWithTheme } from './helpers';

const light = themes.light;

const labels = {
  searchPlaceholder: 'Search logs',
  follow: 'Follow',
  copy: 'Copy',
};

const samples: readonly (readonly [string, ReactElement])[] = [
  ['LogStreamBox', <LogStreamBox key="logs" labels={labels} lines={['line one', 'line two']} />],
  [
    'MonospaceCodeEditor',
    <MonospaceCodeEditor key="editor" onChangeText={() => {}} value={'services:\n  web:'} />,
  ],
];

describe.each(MODES)('%s mode', (mode) => {
  it.each(samples)('renders %s', (_name, element) => {
    expect(renderWithTheme(element, mode).toJSON()).toBeTruthy();
  });
});

describe('LogStreamBox', () => {
  it('renders log lines in the code viewport', () => {
    renderWithTheme(<LogStreamBox key="logs" labels={labels} lines={['line one', 'line two']} />);

    expect(screen.getByText('line one')).toBeOnTheScreen();
    expect(screen.getByText('line two')).toBeOnTheScreen();
  });

  it('highlights search matches', () => {
    renderWithTheme(<LogStreamBox labels={labels} lines={['error: boom', 'ok']} search="BOOM" />);

    const highlights = screen.getAllByTestId('log-highlight');
    expect(highlights).toHaveLength(1);
    expect(highlights[0]).toHaveTextContent('boom');
  });

  it('reports toolbar interactions', () => {
    const onSearchChange = jest.fn();
    const onToggleFollow = jest.fn();
    const onLineCountChange = jest.fn();
    const onCopy = jest.fn();
    renderWithTheme(
      <LogStreamBox
        follow={false}
        labels={labels}
        lineCount={200}
        lineCountOptions={[100, 200, 500]}
        lines={['line one']}
        onCopy={onCopy}
        onLineCountChange={onLineCountChange}
        onSearchChange={onSearchChange}
        onToggleFollow={onToggleFollow}
        search=""
      />,
    );

    fireEvent.changeText(screen.getByLabelText('Search logs'), 'nginx');
    fireEvent(screen.getByLabelText('Follow'), 'valueChange', true);
    fireEvent.press(screen.getByLabelText('500'));
    fireEvent.press(screen.getByLabelText('Copy'));

    expect(onSearchChange).toHaveBeenCalledWith('nginx');
    expect(onToggleFollow).toHaveBeenCalledWith(true);
    expect(onLineCountChange).toHaveBeenCalledWith(500);
    expect(onCopy).toHaveBeenCalledTimes(1);
  });
});

describe('MonospaceCodeEditor', () => {
  it('renders one number per line', () => {
    renderWithTheme(<MonospaceCodeEditor value={'a\nb\nc'} />);

    expect(screen.getByTestId('line-1')).toHaveTextContent('1');
    expect(screen.getByTestId('line-2')).toHaveTextContent('2');
    expect(screen.getByTestId('line-3')).toHaveTextContent('3');
  });

  it('reports edits', () => {
    const onChangeText = jest.fn();
    renderWithTheme(<MonospaceCodeEditor onChangeText={onChangeText} value="a" />);

    fireEvent.changeText(screen.getByTestId('code-editor'), 'x\ny');

    expect(onChangeText).toHaveBeenCalledWith('x\ny');
  });

  it('marks the error line', () => {
    renderWithTheme(<MonospaceCodeEditor errorLine={2} value={'a\nb\nc'} />);

    expect(screen.getByTestId('line-2')).toHaveStyle({
      backgroundColor: light.color['status.dangerBg'],
    });
    expect(screen.getByTestId('line-1')).not.toHaveStyle({
      backgroundColor: light.color['status.dangerBg'],
    });
  });
});
