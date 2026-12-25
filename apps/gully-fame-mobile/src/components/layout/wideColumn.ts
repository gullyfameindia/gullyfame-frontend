import { useWindowDimensions } from "react-native";

/** Width of the screens shown as grids (Search, profiles). The web build uses wideColumn.web.ts. */
export const useWideColumn = (): number => useWindowDimensions().width;
