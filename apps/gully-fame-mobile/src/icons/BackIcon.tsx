import Svg, { Path } from "react-native-svg";

/** Back chevron used in every screen header (matches Ionicons "chevron-back"). */
export const BackIcon = ({ color = "#F7F1E8", size = 28 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M15 5l-7 7 7 7"
      stroke={color}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
