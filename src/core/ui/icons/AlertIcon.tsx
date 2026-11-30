import Svg, { Circle, Line } from 'react-native-svg';

interface AlertIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function AlertIcon({ size, color, strokeWidth }: AlertIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={strokeWidth} />
      <Line
        x1="12"
        y1="7.5"
        x2="12"
        y2="13.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <Circle cx="12" cy="16.6" r="0.9" fill={color} />
    </Svg>
  );
}
