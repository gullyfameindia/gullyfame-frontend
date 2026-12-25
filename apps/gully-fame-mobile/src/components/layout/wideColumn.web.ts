import { useWindowDimensions } from "react-native";
import { useSideNavWidth, useWindowWidth } from "./sideNav.web";

export const WIDE_COLUMN_MAX = 935;

/** Computer screens: Search and profiles get a wide column. Phone-sized windows: the window. */
export function useWideColumn(): number {
  const capped = useWindowDimensions().width;
  const side = useSideNavWidth();
  const windowWidth = useWindowWidth();
  return side ? Math.min(WIDE_COLUMN_MAX, windowWidth - side - 32) : capped;
}
