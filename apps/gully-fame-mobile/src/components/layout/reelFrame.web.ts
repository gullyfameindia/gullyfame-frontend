import { WEB_MAX_WIDTH } from "@/utils/webLayout";
import { useSideNavWidth, useWindowWidth } from "./sideNav.web";

/** Width of the strip beside the video that holds the like, comment and share buttons. */
const BUTTONS = 88;
/** Width of the name and caption on the other side of the video, when the window has room. */
const CAPTION = 300;

export type ReelFrame = { video: number; column: number; buttons: number; caption: number };

/** Computer screens: a tall 9:16 video with the caption and buttons beside it. Null on phone-sized windows. */
export function useReelFrame(height: number): ReelFrame | null {
  const side = useSideNavWidth();
  const windowWidth = useWindowWidth();
  if (!side) return null;
  const video = Math.min(WEB_MAX_WIDTH, Math.round((height * 9) / 16));
  // Room for the caption, the video, the buttons and the up/down arrows.
  const caption = windowWidth >= side + CAPTION + video + BUTTONS + 160 ? CAPTION : 0;
  return { video, column: caption + video + BUTTONS, buttons: BUTTONS, caption };
}
