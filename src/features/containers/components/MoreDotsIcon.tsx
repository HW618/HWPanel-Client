import Svg, { Circle } from 'react-native-svg';

interface MoreDotsIconProps {
  size: number;
  color: string;
}

export function MoreDotsIcon({ size, color }: MoreDotsIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Circle cx={5} cy={12} fill={color} r={1.5} />
      <Circle cx={12} cy={12} fill={color} r={1.5} />
      <Circle cx={19} cy={12} fill={color} r={1.5} />
    </Svg>
  );
}
