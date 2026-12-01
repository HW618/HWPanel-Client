import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { Button } from '../Button';
import { DangerConfirmDialog } from '../DangerConfirmDialog';
import {
  DangerConfirmProvider,
  useDangerConfirm,
  type DangerConfirmResult,
} from '../DangerConfirmProvider';
import { MODES, renderWithTheme } from './helpers';

const checkboxes = [{ key: 'data', label: 'Also delete data' }];

function dialogProps() {
  return {
    cancelLabel: 'Cancel',
    checkboxes,
    confirmLabel: 'Delete',
    description: 'This cannot be undone.',
    title: 'Delete container',
  };
}

const samples: readonly (readonly [string, ReactElement])[] = [
  [
    'DangerConfirmDialog',
    <DangerConfirmDialog
      key="dialog"
      {...dialogProps()}
      onCancel={() => {}}
      onConfirm={() => {}}
      testID="dialog"
      visible
    />,
  ],
];

describe.each(MODES)('%s mode', (mode) => {
  it.each(samples)('renders %s', (_name, element) => {
    expect(renderWithTheme(element, mode).toJSON()).toBeTruthy();
  });
});

describe('DangerConfirmDialog', () => {
  it('renders the target and leaves checkboxes unchecked', () => {
    renderWithTheme(
      <DangerConfirmDialog
        {...dialogProps()}
        onCancel={() => {}}
        onConfirm={() => {}}
        testID="dialog"
        visible
      />,
    );

    expect(screen.getByText('Delete container')).toBeOnTheScreen();
    expect(screen.getByText('This cannot be undone.')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('does not cancel when the overlay is pressed', () => {
    const onCancel = jest.fn();
    renderWithTheme(
      <DangerConfirmDialog
        {...dialogProps()}
        onCancel={onCancel}
        onConfirm={() => {}}
        testID="dialog"
        visible
      />,
    );

    fireEvent.press(screen.getByTestId('dialog-overlay'));

    expect(onCancel).not.toHaveBeenCalled();
  });

  it('reports the checkbox state on confirm', () => {
    const onConfirm = jest.fn();
    renderWithTheme(
      <DangerConfirmDialog
        {...dialogProps()}
        onCancel={() => {}}
        onConfirm={onConfirm}
        testID="dialog"
        visible
      />,
    );

    fireEvent.press(screen.getByRole('checkbox'));
    fireEvent.press(screen.getByLabelText('Delete'));

    expect(onConfirm).toHaveBeenCalledWith({ data: true });
  });

  it('keeps confirm disabled until required checkboxes are checked', () => {
    renderWithTheme(
      <DangerConfirmDialog
        {...dialogProps()}
        checkboxes={[{ key: 'force', label: 'Force delete', required: true }]}
        onCancel={() => {}}
        onConfirm={() => {}}
        testID="dialog"
        visible
      />,
    );

    expect(screen.getByLabelText('Delete')).toBeDisabled();

    fireEvent.press(screen.getByRole('checkbox'));

    expect(screen.getByLabelText('Delete')).not.toBeDisabled();
  });

  it('locks the dialog while confirming', () => {
    renderWithTheme(
      <DangerConfirmDialog
        {...dialogProps()}
        confirming
        onCancel={() => {}}
        onConfirm={() => {}}
        testID="dialog"
        visible
      />,
    );

    expect(screen.getByTestId('dialog-confirm-loading')).toBeOnTheScreen();
    expect(screen.getByTestId('dialog-cancel')).toBeDisabled();
  });

  it('renders nothing when hidden', () => {
    renderWithTheme(
      <DangerConfirmDialog
        {...dialogProps()}
        onCancel={() => {}}
        onConfirm={() => {}}
        testID="dialog"
        visible={false}
      />,
    );

    expect(screen.queryByText('Delete container')).toBeNull();
  });
});

function Trigger({
  onResult,
  onConfirm,
}: {
  onResult: (result: DangerConfirmResult | null) => void;
  onConfirm: (checked: Record<string, boolean>) => void | Promise<void>;
}) {
  const confirm = useDangerConfirm();

  return (
    <Button
      label="Open dialog"
      onPress={() => {
        void confirm({
          cancelLabel: 'Cancel',
          checkboxes,
          confirmLabel: 'Delete',
          description: 'This cannot be undone.',
          onConfirm,
          title: 'Delete container',
        }).then(onResult);
      }}
    />
  );
}

describe('useDangerConfirm', () => {
  it('resolves with the checked state and closes after confirming', async () => {
    const onConfirm = jest.fn();
    const onResult = jest.fn();
    renderWithTheme(
      <DangerConfirmProvider>
        <Trigger onConfirm={onConfirm} onResult={onResult} />
      </DangerConfirmProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Open dialog'));
    });
    expect(screen.getByText('Delete container')).toBeOnTheScreen();

    fireEvent.press(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Delete'));
    });

    expect(onConfirm).toHaveBeenCalledWith({ data: true });
    expect(onResult).toHaveBeenCalledWith({ checked: { data: true } });
    expect(screen.queryByText('Delete container')).toBeNull();
  });

  it('resolves null when cancelled', async () => {
    const onResult = jest.fn();
    renderWithTheme(
      <DangerConfirmProvider>
        <Trigger onConfirm={() => {}} onResult={onResult} />
      </DangerConfirmProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Open dialog'));
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Cancel'));
    });

    expect(onResult).toHaveBeenCalledWith(null);
  });

  it('requires the provider', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Trigger onConfirm={() => {}} onResult={() => {}} />)).toThrow(
      'DangerConfirmProvider',
    );

    consoleError.mockRestore();
  });
});
