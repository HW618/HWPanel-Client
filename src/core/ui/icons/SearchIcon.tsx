import Svg, { Circle, Line } from 'react-native-svg';

interface SearchIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function SearchIcon({ size, color, strokeWidth }: SearchIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth={strokeWidth} />
      <Line
        x1="16.5"
        y1="16.5"
        x2="21"
        y2="21"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}
