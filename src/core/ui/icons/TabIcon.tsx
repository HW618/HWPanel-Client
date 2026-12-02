import Svg, { Circle, Path, Rect } from 'react-native-svg';

export const TAB_ICON_NAMES = [
  'overview',
  'containers',
  'apps',
  'tasks',
  'website',
  'logs',
  'toolbox',
  'ai',
  'settings',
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
          <Path d="M5.5 5.5h13M5.5 12h13M5.5 18.5h8" {...strokeProps} />
        </>
      ) : null}

      {name === 'toolbox' ? (
        <>
          <Rect x={3} y={7.2} width={18} height={13.2} rx={2.8} {...strokeProps} />
          <Path
            d="M8.2 7.2V5.4a1.8 1.8 0 0 1 1.8-1.8h4a1.8 1.8 0 0 1 1.8 1.8v1.8"
            {...strokeProps}
          />
          <Path d="M3.4 12.2c5.4 2.2 11.8 2.2 17.2 0M9.5 13.4h5" {...strokeProps} />
        </>
      ) : null}

      {name === 'ai' ? (
        <>
          <Path
            d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.5l-1.8-5.9-5.7-1.8L10.2 9 12 3.5Z"
            {...strokeProps}
          />
          <Path
            d="m18.2 16 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"
            {...strokeProps}
          />
        </>
      ) : null}

      {name === 'settings' ? (
        <>
          <Path d="M4 7h10M18 7h2M4 17h2M10 17h10" {...strokeProps} />
          <Circle cx={16} cy={7} r={2} {...strokeProps} />
          <Circle cx={8} cy={17} r={2} {...strokeProps} />
        </>
      ) : null}
    </Svg>
  );
}
