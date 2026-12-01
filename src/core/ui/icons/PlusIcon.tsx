import Svg, { Path } from 'react-native-svg';

interface PlusIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function PlusIcon({ size, color, strokeWidth }: PlusIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 5v14M5 12h14"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}
