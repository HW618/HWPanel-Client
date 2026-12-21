import { act, renderHook } from '@testing-library/react-native';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { useSectionVisibility } from '../visibility';

function layout(y = 0, height = 0): LayoutChangeEvent {
  return {
    nativeEvent: { layout: { height, width: 0, x: 0, y } },
  } as LayoutChangeEvent;
}

function scroll(y: number): NativeSyntheticEvent<NativeScrollEvent> {
  return {
    nativeEvent: { contentOffset: { x: 0, y } },
  } as NativeSyntheticEvent<NativeScrollEvent>;
}

describe('useSectionVisibility', () => {
  it('stays hidden until both the viewport and the section have a layout', () => {
    const { result } = renderHook(() => useSectionVisibility());

    act(() => result.current.onSectionLayout(layout(100)));
    expect(result.current.visible).toBe(false);

    act(() => result.current.onViewportLayout(layout(0, 0)));
    expect(result.current.visible).toBe(false);
  });

  it('reveals a section already inside the viewport', () => {
    const { result } = renderHook(() => useSectionVisibility());

    act(() => {
      result.current.onViewportLayout(layout(0, 800));
      result.current.onSectionLayout(layout(600));
    });

    expect(result.current.visible).toBe(true);
  });

  it('reveals a below-the-fold section after scrolling and never hides it again', () => {
    const { result } = renderHook(() => useSectionVisibility());

    act(() => {
      result.current.onViewportLayout(layout(0, 800));
      result.current.onSectionLayout(layout(2000));
    });
    expect(result.current.visible).toBe(false);

    act(() => result.current.onScroll?.(scroll(1400)));
    expect(result.current.visible).toBe(true);

    // Once revealed, the scroll listener is dropped so scrolling costs nothing.
    expect(result.current.onScroll).toBeUndefined();

    act(() => result.current.onScroll?.(scroll(0)));
    expect(result.current.visible).toBe(true);
  });
});
