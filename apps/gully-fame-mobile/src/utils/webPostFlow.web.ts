import { useSyncExternalStore } from "react";

/** The video chosen in the browser, as read from the file. */
export interface FlowSource {
  uri: string;
  mimeType: string;
  width: number;
  height: number;
  duration: number;
}

/** What the creator changed on the Crop and Edit steps. */
export interface FlowEdits {
  /** Width / height of the crop; null keeps the original shape. */
  ratio: number | null;
  /** Where the crop sits in the frame, 0..1 in each direction (0.5 = centred). */
  x: number;
  y: number;
  trimStart: number;
  trimEnd: number;
  sound: boolean;
  /** Second of the video used as cover, when no picture was chosen. */
  coverTime: number;
  /** A cover picture from the computer. */
  coverImage: string | null;
}

interface FlowState {
  source: FlowSource | null;
  edits: FlowEdits | null;
  /** The editor window that is showing, if any. */
  step: "crop" | "edit" | null;
  /** Passed on to the post screen (competition and the like). */
  params: Record<string, string>;
  sharing: boolean;
}

let state: FlowState = { source: null, edits: null, step: null, params: {}, sharing: false };
const listeners = new Set<() => void>();
/** The finished file and its cover picture, for the post screen; `cut` tells which crop/trim/sound made it. */
let result: { fileUri: string; cover?: string; cut: string } | null = null;

export function setFlow(next: Partial<FlowState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const useFlow = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state
  );

export function startFlow(source: FlowSource, params: Record<string, string>) {
  result = null;
  const edits = { ratio: null, x: 0.5, y: 0.5, trimStart: 0, trimEnd: source.duration, sound: true, coverTime: 0, coverImage: null };
  setFlow({ source, edits, params, step: "crop", sharing: false });
}

export const setResult = (fileUri: string, cover: string | undefined, cut: string) => {
  result = { fileUri, cover, cut };
};

/** The file already made with this crop, trim and sound, so it isn't made twice. */
export const finishedFile = (cut: string): string | null => (result?.cut === cut ? result.fileUri : null);

/** False after a page refresh: the chosen file is gone and can't be posted any more. */
export const isFlowFile = (fileUri: string) => result?.fileUri === fileUri;

export const closeFlow = () => setFlow({ step: null, source: null, edits: null });

/** The post screen's back arrow: shows the Edit step again when this post came through the editor. */
export function backToEditor(): boolean {
  if (!state.source || !result) return false;
  setFlow({ step: "edit" });
  return true;
}

export const getWebCover = (fileUri: string): string | undefined => (result?.fileUri === fileUri ? result.cover : undefined);

export const useEditorOpen = (): boolean => useFlow().step !== null;
export const useSharingOpen = (): boolean => useFlow().sharing;

export const showSharing = () => setFlow({ sharing: true, source: null, edits: null, step: null });
