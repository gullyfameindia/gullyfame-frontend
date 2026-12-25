/** Web only: the video editor that opens before the post screen. Phones have their own editor. */
export const backToEditor = (): boolean => false;
export const getWebCover = (_fileUri: string): string | undefined => undefined;
export const showSharing = (): void => {};
/** True while the editor window covers the post screen. */
export const useEditorOpen = (): boolean => false;
/** True while the Sharing window shows the upload, so the banner doesn't repeat it. */
export const useSharingOpen = (): boolean => false;
