import { useCallback, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export interface SectionVisibility {
  /** True once the section has entered the viewport (or its preload margin). */
  visible: boolean;
  /** Scroll listener; undefined once visible, so the tree stops receiving scrolls. */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onSectionLayout: (event: LayoutChangeEvent) => void;
  onViewportLayout: (event: LayoutChangeEvent) => void;
}

/**
 * Page-visibility gate for below-the-fold sections. The first layout of the
 * scroll viewport and of the section decide whether the section is already on
 * screen; later scrolls reveal it. Visibility is one-way so the section keeps
 * its query cache once seen, and the scroll listener is dropped at that point.
 */
export function useSectionVisibility(preloadPx = 240): SectionVisibility {
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const sectionY = useRef<number | null>(null);
  const viewport = useRef({ height: 0, offset: 0 });

  const revealIfNear = useCallback(() => {
    if (visibleRef.current || sectionY.current == null || viewport.current.height <= 0) {
      return;
    }
    const bottom = viewport.current.offset + viewport.current.height + preloadPx;
    if (sectionY.current <= bottom) {
      visibleRef.current = true;
      setVisible(true);
    }
  }, [preloadPx]);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      viewport.current.offset = event.nativeEvent.contentOffset.y;
      revealIfNear();
    },
    [revealIfNear],
  );

  const onViewportLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewport.current.height = event.nativeEvent.layout.height;
      revealIfNear();
    },
    [revealIfNear],
  );

  const onSectionLayout = useCallback(
    (event: LayoutChangeEvent) => {
      sectionY.current = event.nativeEvent.layout.y;
      revealIfNear();
    },
    [revealIfNear],
  );

  return {
    onScroll: visible ? undefined : onScroll,
    onSectionLayout,
    onViewportLayout,
    visible,
  };
}
