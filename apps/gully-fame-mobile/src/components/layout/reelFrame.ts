/** Android/iOS: Reels fill the screen. The web build uses reelFrame.web.ts. */
export type ReelFrame = { video: number; column: number; buttons: number; caption: number };
export const useReelFrame = (_height: number): ReelFrame | null => null;
