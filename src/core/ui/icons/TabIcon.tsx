import Svg, { Circle, Path, Rect } from 'react-native-svg';

export const TAB_ICON_NAMES = [
  'overview',
  'containers',
  'apps',
  'tasks',
  'website',
  'logs',
  'settings',
  'toolbox',
  'shield',
  'all',
] as const;

export type TabIconName = (typeof TAB_ICON_NAMES)[number];

interface TabIconProps {
  name: TabIconName;
  size: number;
  color: string;
}

/**
 * Minimal line icons for configurable feature tabs. Geometry lives inside a
 * 24x24 viewBox; size and color always come from the theme.
 */
export function TabIcon({ name, size, color }: TabIconProps) {
  const strokeProps = {
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none' as const,
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'overview' ? (
        <>
          <Path d="M3.5 13a8.5 8.5 0 0 1 17 0" {...strokeProps} />
          <Path d="M12 13l3.5-3.5" {...strokeProps} />
          <Circle cx={12} cy={13} r={1.4} {...strokeProps} />
          <Path d="M4 17.5h16" {...strokeProps} />
        </>
      ) : null}

      {name === 'containers' ? (
        <>
          <Path d="M12 3.2 19.8 7.6v8.8L12 20.8 4.2 16.4V7.6L12 3.2Z" {...strokeProps} />
          <Path d="M4.2 7.6 12 12l7.8-4.4M12 12v8.8" {...strokeProps} />
        </>
      ) : null}

      {name === 'apps' ? (
        <>
          <Rect x={4} y={4} width={6.4} height={6.4} rx={1.6} {...strokeProps} />
          <Rect x={13.6} y={4} width={6.4} height={6.4} rx={1.6} {...strokeProps} />
          <Rect x={4} y={13.6} width={6.4} height={6.4} rx={1.6} {...strokeProps} />
          <Rect x={13.6} y={13.6} width={6.4} height={6.4} rx={1.6} {...strokeProps} />
        </>
      ) : null}

      {name === 'tasks' ? (
        <>
          <Circle cx={12} cy={12} r={8.4} {...strokeProps} />
          <Path d="M12 7.4V12l3.1 2" {...strokeProps} />
        </>
      ) : null}

      {name === 'website' ? (
        <>
          <Circle cx={12} cy={12} r={8.4} {...strokeProps} />
          <Path
            d="M3.6 12h16.8M12 3.6c2.3 2.4 3.5 5.2 3.5 8.4s-1.2 6-3.5 8.4c-2.3-2.4-3.5-5.2-3.5-8.4s1.2-6 3.5-8.4Z"
            {...strokeProps}
          />
        </>
      ) : null}

      {name === 'logs' ? (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={2.4} {...strokeProps} />
          <Path d="M7.4 9h9.2M7.4 12h9.2M7.4 15h5.6" {...strokeProps} />
        </>
      ) : null}

      {name === 'settings' ? (
        <>
          <Path d="M4 7h10M18 7h2M4 17h2M10 17h10" {...strokeProps} />
          <Circle cx={16} cy={7} r={2} {...strokeProps} />
          <Circle cx={8} cy={17} r={2} {...strokeProps} />
        </>
      ) : null}

      {name === 'toolbox' ? (
        <Path
          d="M20 5.5a4 4 0 0 1-5.3 5.3L6 19.5 4.5 18l8.7-8.7A4 4 0 0 1 18.5 4l-2.6 2.6 1.5 1.5L20 5.5Z"
          {...strokeProps}
        />
      ) : null}

      {name === 'shield' ? (
        <Path
          d="M12 3.5 19 6v6c0 4.2-2.9 7.2-7 8.5-4.1-1.3-7-4.3-7-8.5V6l7-2.5Z"
          {...strokeProps}
        />
      ) : null}

      {name === 'all' ? (
        <>
          <Rect x={4} y={4} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={9.8} y={4} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={15.6} y={4} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={4} y={9.8} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={9.8} y={9.8} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={15.6} y={9.8} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={4} y={15.6} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={9.8} y={15.6} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
          <Rect x={15.6} y={15.6} width={4.4} height={4.4} rx={1.1} {...strokeProps} />
        </>
      ) : null}
    </Svg>
  );
}
