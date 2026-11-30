import Svg, { Path } from 'react-native-svg';

interface ChevronLeftIconProps {
  size: number;
  color: string;
  strokeWidth: number;
}

export function ChevronLeftIcon({ size, color, strokeWidth }: ChevronLeftIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.5 6 8.5 12l6 6"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
