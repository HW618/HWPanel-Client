import Svg, { Path, Rect } from 'react-native-svg';

export type ActionMenuGlyphType =
  'start' | 'stop' | 'restart' | 'logs' | 'remove' | 'rebuild' | 'edit';

interface ActionMenuGlyphProps {
  type: ActionMenuGlyphType;
  color: string;
  size: number;
  strokeWidth: number;
}

export function ActionMenuGlyph({ color, size, strokeWidth, type }: ActionMenuGlyphProps) {
  const stroke = {
    fill: 'none',
    stroke: color,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth,
  };

  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      {type === 'start' ? <Path d="M8 5.5l10 6.5-10 6.5z" {...stroke} /> : null}
      {type === 'stop' ? (
        <Rect height={11} rx={1.5} width={11} x={6.5} y={6.5} {...stroke} />
      ) : null}
      {type === 'restart' ? (
        <>
          <Path d="M20 11a8 8 0 1 0-2.2 5.4" {...stroke} />
          <Path d="M20 4v7h-7" {...stroke} />
        </>
      ) : null}
      {type === 'logs' ? <Path d="M5 6h14M5 12h14M5 18h9" {...stroke} /> : null}
      {type === 'remove' ? (
        <Path d="M5 7h14M9 7V5h6v2M8 10v8M12 10v8M16 10v8M6.5 7l.8 13h9.4l.8-13" {...stroke} />
      ) : null}
      {type === 'rebuild' ? (
        <>
          <Path d="M4 20h16M6 20v-5h12v5M8 11V6h8v5" {...stroke} />
          <Path d="M10 6V3h4v3" {...stroke} />
        </>
      ) : null}
      {type === 'edit' ? (
        <>
          <Path d="M4 20h4l10-10-4-4L4 16z" {...stroke} />
          <Path d="M13.5 6.5l4 4" {...stroke} />
        </>
      ) : null}
    </Svg>
  );
}
