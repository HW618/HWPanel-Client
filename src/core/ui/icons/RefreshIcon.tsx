import Svg, { Path } from 'react-native-svg';

interface RefreshIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function RefreshIcon({ size, color, strokeWidth }: RefreshIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 11a8 8 0 1 0-.7 4.4"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <Path
        d="M20 5.5V11h-5.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
