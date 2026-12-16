import React, { useEffect, useState } from "react";
import { StyleSheet, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector, type GestureType } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";

export interface ItemTransform {
  /** Centre, normalized 0..1 to the media frame. */
  x: number;
  y: number;
  scale: number;
  /** Degrees, clockwise. */
  rotation: number;
}

export const MIN_SCALE = 0.2;
export const MAX_SCALE = 8;

/**
 * Shared by every item of one canvas (see EditLayers). The canvas owns the two-finger
 * pinch and rotation, so the second finger may land anywhere on the frame, not only on the item;
 * it applies them to the item the first finger is on (activeId).
 */
export interface TransformRig {
  activeId: SharedValue<string>;
  /** Live pinch factor and rotation (degrees) of the active item. */
  pinch: SharedValue<number>;
  turn: SharedValue<number>;
  /** The canvas's pinch and rotation, which must run together with an item's drag. */
  canvasGestures: GestureType[];
  /** True while a finger is on an item: the canvas then takes touches so it sees the second finger. */
  setManipulating: (on: boolean) => void;
}

interface TransformableItemProps extends ItemTransform {
  id: string;
  rig: TransformRig;
  frameWidth: number;
  frameHeight: number;
  /** Absolute screen Y below which a release deletes the item. */
  trashTop: number;
  children: React.ReactNode;
  onTap?: () => void;
  onDragChange?: (dragging: boolean, overTrash: boolean) => void;
  onCommit: (transform: ItemTransform) => void;
  onDelete: () => void;
  /** Unscaled size of the item, reported for export. */
  onMeasure?: (width: number, height: number) => void;
}

const clamp = (v: number, min: number, max: number) => {
  "worklet";
  return Math.min(max, Math.max(min, v));
};

/**
 * Wraps an overlay (text, emoji, sticker, image) so it can be moved with one finger and
 * resized / rotated with two. Live transforms run on the UI thread; the result is committed once,
 * when the finger on the item lifts.
 */
const TransformableItem: React.FC<TransformableItemProps> = ({
  id,
  rig,
  x,
  y,
  scale,
  rotation,
  frameWidth,
  frameHeight,
  trashTop,
  children,
  onTap,
  onDragChange,
  onCommit,
  onDelete,
  onMeasure,
}) => {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const overTrash = useSharedValue(false);
  const { activeId, pinch, turn, canvasGestures, setManipulating } = rig;

  const resetLive = () => {
    tx.value = 0;
    ty.value = 0;
    if (activeId.value === id) {
      activeId.value = "";
      pinch.value = 1;
      turn.value = 0;
    }
  };

  // Committed props now hold the move; drop the live offsets (here, so the item never flickers back).
  useEffect(resetLive, [x, y, scale, rotation]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (dx: number, dy: number, s: number, r: number, deleteIt: boolean) => {
    setManipulating(false);
    onDragChange?.(false, false);
    if (deleteIt) {
      onDelete();
      return;
    }
    const next = {
      x: clamp(x + dx / frameWidth, 0, 1),
      y: clamp(y + dy / frameHeight, 0, 1),
      scale: clamp(scale * s, MIN_SCALE, MAX_SCALE),
      rotation: rotation + r,
    };
    if (next.x === x && next.y === y && next.scale === scale && next.rotation === rotation) {
      // Nothing changed (a tap, or pushed against an edge): props won't change, so reset here.
      resetLive();
      return;
    }
    onCommit(next);
  };

  const reportDrag = (dragging: boolean, trash: boolean) => onDragChange?.(dragging, trash);

  const pan = Gesture.Pan()
    .onBegin(() => {
      // Finger down: this item becomes the one a two-finger pinch anywhere on the canvas resizes.
      activeId.value = id;
      pinch.value = 1;
      turn.value = 0;
      runOnJS(setManipulating)(true);
    })
    .onStart(() => {
      runOnJS(reportDrag)(true, false);
    })
    .onUpdate((e) => {
      tx.value = e.translationX;
      ty.value = e.translationY;
      const isOver = e.absoluteY > trashTop;
      if (isOver !== overTrash.value) {
        overTrash.value = isOver;
        runOnJS(reportDrag)(true, isOver);
      }
    })
    .onFinalize(() => {
      const mine = activeId.value === id;
      runOnJS(finish)(tx.value, ty.value, mine ? pinch.value : 1, mine ? turn.value : 0, overTrash.value);
      overTrash.value = false;
    })
    .simultaneousWithExternalGesture(...canvasGestures);

  const tap = Gesture.Tap().onEnd(() => {
    if (onTap) runOnJS(onTap)();
  });

  const gesture = Gesture.Race(pan, tap);

  const animatedStyle = useAnimatedStyle(() => {
    const mine = activeId.value === id;
    return {
      transform: [
        { translateX: tx.value },
        { translateY: ty.value },
        { scale: clamp(scale * (mine ? pinch.value : 1), MIN_SCALE, MAX_SCALE) },
        { rotate: `${rotation + (mine ? turn.value : 0)}deg` },
      ],
      opacity: overTrash.value ? 0.5 : 1,
    };
  });

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.width || height !== size.height) {
      setSize({ width, height });
      onMeasure?.(width, height);
    }
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        onLayout={handleLayout}
        style={[
          styles.item,
          { left: x * frameWidth - size.width / 2, top: y * frameHeight - size.height / 2 },
          animatedStyle,
        ]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  item: { position: "absolute" },
});

export default TransformableItem;
