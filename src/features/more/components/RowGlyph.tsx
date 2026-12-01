import Svg, { Circle, Path } from 'react-native-svg';

export type RowGlyphName =
  'about' | 'appearance' | 'check' | 'chevron' | 'polling' | 'security' | 'websites';

interface RowGlyphProps {
  name: RowGlyphName;
  size: number;
  color: string;
  strokeWidth: number;
}

/**
 * Line glyphs for the More tab's grouped list. Geometry lives in a 24x24
 * viewBox; colour and size always come from the theme.
 */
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
      {name === 'websites' ? (
        <>
          <Circle cx={12} cy={12} r={8.4} {...stroke} />
          <Path
            d="M3.6 12h16.8M12 3.6c2.3 2.4 3.5 5.2 3.5 8.4s-1.2 6-3.5 8.4c-2.3-2.4-3.5-5.2-3.5-8.4s1.2-6 3.5-8.4Z"
            {...stroke}
          />
        </>
      ) : null}

      {name === 'appearance' ? (
        <>
          <Path d="M20.4 14.2A8.4 8.4 0 1 1 9.8 3.6a6.8 6.8 0 0 0 10.6 10.6Z" {...stroke} />
        </>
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
