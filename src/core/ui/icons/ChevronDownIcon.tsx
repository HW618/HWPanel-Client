import Svg, { Path } from 'react-native-svg';

interface ChevronDownIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function ChevronDownIcon({ size, color, strokeWidth }: ChevronDownIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.5 9.5 12 15l5.5-5.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
