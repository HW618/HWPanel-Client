import Svg, { Circle, Path, Rect } from 'react-native-svg';

interface ServerIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function ServerIcon({ size, color, strokeWidth }: ServerIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={4} y={4} width={16} height={6.2} rx={1.8} stroke={color} strokeWidth={strokeWidth} />
      <Rect
        x={4}
        y={13.8}
        width={16}
        height={6.2}
        rx={1.8}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Circle cx={7.6} cy={7.1} r={0.9} fill={color} />
      <Circle cx={7.6} cy={16.9} r={0.9} fill={color} />
      <Path d="M11 7.1h6M11 16.9h6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}
