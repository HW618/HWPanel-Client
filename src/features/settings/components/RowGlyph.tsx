import Svg, { Circle, Path } from 'react-native-svg';

export type RowGlyphName =
  | 'about'
  | 'appearance'
  | 'check'
  | 'chevron'
  | 'navigation'
  | 'overview'
  | 'polling'
  | 'quick'
  | 'security';

interface RowGlyphProps {
  name: RowGlyphName;
  size: number;
  color: string;
  strokeWidth: number;
}

export function RowGlyph({ name, size, color, strokeWidth }: RowGlyphProps) {
  const stroke = {
    fill: 'none' as const,
    stroke: color,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth,
  };

  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      {name === 'overview' ? (
        <>
          <Path d="M3.5 13a8.5 8.5 0 0 1 17 0" {...stroke} />
          <Path d="M12 13l3.5-3.5" {...stroke} />
          <Circle cx={12} cy={13} r={1.4} {...stroke} />
          <Path d="M4 17.5h16" {...stroke} />
        </>
      ) : null}

      {name === 'navigation' ? (
        <>
          <Path d="M4 7h16M4 12h16M4 17h16" {...stroke} />
          <Circle cx={8} cy={7} fill={color} r={1.2} />
          <Circle cx={16} cy={12} fill={color} r={1.2} />
          <Circle cx={10} cy={17} fill={color} r={1.2} />
        </>
      ) : null}

      {name === 'quick' ? (
        <Path d="m13.5 3.8-7 9.4h5.2l-1.2 7 7-9.8h-5.2l1.2-6.6Z" {...stroke} />
      ) : null}

      {name === 'appearance' ? (
        <Path d="M20.4 14.2A8.4 8.4 0 1 1 9.8 3.6a6.8 6.8 0 0 0 10.6 10.6Z" {...stroke} />
      ) : null}

      {name === 'polling' ? <Path d="M3.5 12h4l2.4-6 4.2 12 2.4-6h4" {...stroke} /> : null}

      {name === 'security' ? (
        <>
          <Path d="M12 3.4 19 6v5.4c0 4.3-2.8 7.4-7 9.2-4.2-1.8-7-4.9-7-9.2V6l7-2.6Z" {...stroke} />
          <Path d="m8.9 12 2.1 2.1 4.1-4.2" {...stroke} />
        </>
      ) : null}

      {name === 'about' ? (
        <>
          <Circle cx={12} cy={12} r={8.4} {...stroke} />
          <Path d="M12 11v5.2" {...stroke} />
          <Circle cx={12} cy={7.8} fill={color} r={1} />
        </>
      ) : null}

      {name === 'check' ? <Path d="m5.5 12.5 4.2 4.2 8.8-9" {...stroke} /> : null}

      {name === 'chevron' ? <Path d="m9.5 5.5 7 6.5-7 6.5" {...stroke} /> : null}
    </Svg>
  );
}
