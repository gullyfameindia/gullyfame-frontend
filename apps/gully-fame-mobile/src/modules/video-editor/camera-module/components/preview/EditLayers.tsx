import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Path } from "react-native-svg";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useSharedValue } from "react-native-reanimated";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { removeSticker, removeText, setCaptions, updateSticker, updateText } from "@/store/slices/editorSlice";
import type { LayerBase, TextItem } from "@/types/editor.types";
import TransformableItem, { type TransformRig } from "./TransformableItem";
import StyledText from "./StyledText";
import { DEFAULT_TEXT_SIZE, styleOfText, textFieldsOfStyle } from "./textStyles";
import { captionCenter, captionFontPx } from "./captionLayout";
import type { TextDraft } from "./TextEditorOverlay";

/** The text open in the text editor: drawn from the draft so every change shows live on the media. */
export interface LiveText {
  /** null: a new text, not in the store yet. */
  id: string | null;
  draft: TextDraft;
}

const NEW_TEXT_ID = "__new-text__";

interface EditLayersProps {
  frameWidth: number;
  frameHeight: number;
  /** Absolute screen Y below which a released item is deleted. */
  trashTop: number;
  /** Playback time in seconds; undefined shows every layer (photos). */
  time?: number;
  liveText?: LiveText | null;
  onEditText: (id: string) => void;
  onDragChange: (dragging: boolean, overTrash: boolean) => void;
}

/** Layers are on screen from startTime until endTime (null = the end). */
export const isVisibleAt = (
  layer: Pick<LayerBase, "startTime" | "endTime">,
  time: number | undefined
) =>
  time === undefined ||
  (time >= layer.startTime && (layer.endTime === null || time < layer.endTime));

/**
 * The ONE renderer for everything placed over the media: texts, stickers, doodles and captions.
 * Used by the preview screen and the editor, reading the shared editorSlice, so an item added
 * in one shows in the other. (Filter and adjust apply to the media itself: see FilteredMedia.)
 */
const EditLayers: React.FC<EditLayersProps> = ({
  frameWidth,
  frameHeight,
  trashTop,
  time,
  liveText,
  onEditText,
  onDragChange,
}) => {
  const dispatch = useAppDispatch();
  const texts = useAppSelector((state) => state.editor.texts);
  const stickers = useAppSelector((state) => state.editor.stickers);
  const doodles = useAppSelector((state) => state.editor.doodles);
  const captions = useAppSelector((state) => state.editor.captions);

  // Two-finger resize / rotate. The first finger lands on an item (it becomes activeId); the canvas
  // then takes touches too, so the second finger works anywhere on the frame, as in Instagram.
  const [manipulating, setManipulating] = useState(false);
  const activeId = useSharedValue("");
  const pinch = useSharedValue(1);
  const turn = useSharedValue(0);
  const pinchBase = useSharedValue(1);
  const turnBase = useSharedValue(0);

  const rig = useMemo<TransformRig>(() => {
    // Start from the current live value, so lifting and replacing the second finger doesn't jump.
    const canvasPinch = Gesture.Pinch()
      .onStart(() => {
        pinchBase.value = pinch.value;
      })
      .onUpdate((e) => {
        if (activeId.value) pinch.value = pinchBase.value * e.scale;
      });
    const canvasRotate = Gesture.Rotation()
      .onStart(() => {
        turnBase.value = turn.value;
      })
      .onUpdate((e) => {
        if (activeId.value) turn.value = turnBase.value + (e.rotation * 180) / Math.PI;
      });
    return { activeId, pinch, turn, canvasGestures: [canvasPinch, canvasRotate], setManipulating };
  }, [activeId, pinch, turn, pinchBase, turnBase]);

  const canvasGesture = useMemo(() => Gesture.Simultaneous(...rig.canvasGestures), [rig]);

  if (!frameWidth || !frameHeight) return null;

  return (
    <GestureDetector gesture={canvasGesture}>
      {/* box-none lets taps reach the video (play/pause) until a finger is on an item. */}
      <Animated.View
        style={StyleSheet.absoluteFill}
        pointerEvents={manipulating ? "auto" : "box-none"}
      >
        {/* Doodles sit under stickers and text. */}
        {doodles.some((d) => isVisibleAt(d, time)) && (
          <Svg
            width={frameWidth}
            height={frameHeight}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            {doodles
              .filter((d) => isVisibleAt(d, time) && d.points.length > 0)
              .map((d) => (
                <Path
                  key={d.id}
                  d={d.points
                    .map(
                      (p, i) => `${i === 0 ? "M" : "L"} ${p.x * frameWidth} ${p.y * frameHeight}`
                    )
                    .join(" ")}
                  stroke={d.color}
                  strokeWidth={d.width * frameWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
          </Svg>
        )}

        {stickers
          .filter((s) => isVisibleAt(s, time))
          .map((s) => (
            <TransformableItem
              key={s.id}
              id={s.id}
              rig={rig}
              x={s.x}
              y={s.y}
              scale={s.scale}
              rotation={s.rotation}
              frameWidth={frameWidth}
              frameHeight={frameHeight}
              trashTop={trashTop}
              onDragChange={onDragChange}
              onCommit={(tr) => dispatch(updateSticker({ id: s.id, updates: tr }))}
              onDelete={() => dispatch(removeSticker(s.id))}
            >
              <Image
                source={{ uri: s.imageUrl }}
                style={{ width: s.size * frameWidth, height: s.boxHeight ? s.boxHeight * frameHeight : s.size * frameWidth }}
                contentFit={s.fill ? "fill" : "contain"}
              />
            </TransformableItem>
          ))}

        {[
          ...texts.map((t) => (liveText && t.id === liveText.id ? liveItem(t, liveText.draft) : t)),
          ...(liveText && !liveText.id ? [liveItem(null, liveText.draft)] : []),
        ]
          .filter((t) => isVisibleAt(t, time) || t.id === liveText?.id || t.id === NEW_TEXT_ID)
          .map((t) => {
            const fontPx = t.fontSize * frameWidth;
            // While edited, the item only previews: nothing is written to the store (each write is an undo step).
            const isLive = !!liveText && (t.id === liveText.id || t.id === NEW_TEXT_ID);
            const placeholder = isLive && !t.text;
            return (
              <TransformableItem
                // A new key after editing remounts the item, so its new size and lines are measured and saved.
                key={isLive ? `${t.id}-live` : t.id}
                id={t.id}
                rig={rig}
                x={t.x}
                y={t.y}
                scale={t.scale ?? 1}
                rotation={t.rotation}
                frameWidth={frameWidth}
                frameHeight={frameHeight}
                trashTop={trashTop}
                onTap={isLive ? undefined : () => onEditText(t.id)}
                onDragChange={onDragChange}
                onCommit={(tr) => !isLive && dispatch(updateText({ id: t.id, updates: tr }))}
                onDelete={() => !isLive && dispatch(removeText(t.id))}
                onMeasure={(w, h) =>
                  !isLive &&
                  dispatch(
                    updateText({
                      id: t.id,
                      updates: { boxWidth: w / frameWidth, boxHeight: h / frameHeight },
                    })
                  )
                }
              >
                <StyledText
                  text={placeholder ? "Type something" : t.text}
                  style={styleOfText(t)}
                  fontPx={fontPx}
                  maxWidth={frameWidth * 0.9}
                  opacity={placeholder ? 0.5 : undefined}
                  onTextLayout={(e) => {
                    if (isLive) return;
                    const lines = e.nativeEvent.lines.map((l) => l.text.replace(/\s+$/, ""));
                    if (JSON.stringify(lines) !== JSON.stringify(t.lines)) {
                      dispatch(updateText({ id: t.id, updates: { lines } }));
                    }
                  }}
                />
              </TransformableItem>
            );
          })}

        {/* Captions: the whole track moves, resizes and turns together (one shows at a time). */}
        {captions
          .filter((c) => isVisibleAt(c, time))
          .map((c) => {
            const center = captionCenter(c, frameWidth, frameHeight);
            return (
              <TransformableItem
                key={c.id}
                id={c.id}
                rig={rig}
                x={center.x}
                y={center.y}
                scale={c.scale ?? 1}
                rotation={c.rotation ?? 0}
                frameWidth={frameWidth}
                frameHeight={frameHeight}
                // Never deleted by dragging: that would remove every caption.
                trashTop={Number.POSITIVE_INFINITY}
                onDragChange={onDragChange}
                onCommit={(tr) => dispatch(setCaptions(captions.map((other) => ({ ...other, ...tr }))))}
                onDelete={() => undefined}
              >
                <View
                  style={{
                    backgroundColor: c.backgroundColor,
                    borderRadius: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={{
                      color: c.color,
                      fontSize: Math.round(captionFontPx(c, frameWidth)),
                      fontFamily: c.fontFamily === "System" ? undefined : c.fontFamily,
                      textAlign: "center",
                      maxWidth: frameWidth * 0.9 - 20,
                    }}
                  >
                    {c.text}
                  </Text>
                </View>
              </TransformableItem>
            );
          })}
      </Animated.View>
    </GestureDetector>
  );
};

/** A text item showing the editor's draft (for a new text: a placeholder item in the middle). */
function liveItem(t: TextItem | null, draft: TextDraft): TextItem {
  const { text, ...style } = draft;
  const base: TextItem = t ?? {
    id: NEW_TEXT_ID,
    type: "text",
    text: "",
    startTime: 0,
    endTime: null,
    x: 0.5,
    y: 0.45,
    fontSize: DEFAULT_TEXT_SIZE,
    color: style.color,
    rotation: 0,
    opacity: 1,
    scale: 1,
  };
  return { ...base, ...textFieldsOfStyle(style), text };
}

export default EditLayers;
