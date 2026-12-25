import { useSideNavWidth, useWindowWidth } from "./sideNav.web";

/** True when the window has room for the video and the details side by side. */
export const usePostWide = (): boolean => {
  const side = useSideNavWidth();
  return useWindowWidth() - side >= 860 && side > 0;
};
