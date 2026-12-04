import { useRef, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Path } from "react-native-svg";

interface DoodleCanvasProps {
  color: string;
  /** Brush size in screen pixels; stored as a fraction of the frame width. */
  brushSize: number;
  /** Called once per finished stroke with points normalized to the frame (0..1). */
  onStroke: (stroke: { points: { x: number; y: number }[]; color: string; width: number }) => void;
}

/**
 * Transparent drawing surface laid over the editor preview while Doodles is in drawing mode.
 * Finished strokes go to the editor store (EditLayers draws them; the export bakes them).
 */
export default function DoodleCanvas({ color, brushSize, onStroke }: DoodleCanvasProps) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [live, setLive] = useState<{ x: number; y: number }[]>([]);
  const points = useRef<{ x: number; y: number }[]>([]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setFrame({ width, height });
  };

  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const add = (x: number, y: number) => {
    if (!frame.width || !frame.height) return;
    points.current.push({ x: clamp(x / frame.width), y: clamp(y / frame.height) });
    setLive([...points.current]);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((e) => {
      points.current = [];
      add(e.x, e.y);
    })
    .onUpdate((e) => add(e.x, e.y))
    .onFinalize(() => {
      const stroke = points.current;
      points.current = [];
      setLive([]);
      if (stroke.length === 0 || !frame.width) return;
      // A tap becomes a dot: repeat the point so the stroke has length.
      const pts = stroke.length === 1 ? [stroke[0], { ...stroke[0], x: stroke[0].x + 0.001 }] : stroke;
      onStroke({ points: pts, color, width: brushSize / frame.width });
    });

  const d = live.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x * frame.width} ${p.y * frame.height}`).join(" ");

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.canvas} onLayout={onLayout} collapsable={false}>
        {live.length > 0 && (
          <Svg width={frame.width} height={frame.height} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path d={d} stroke={color} strokeWidth={brushSize} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  canvas: { ...StyleSheet.absoluteFill, zIndex: 20 },
});
