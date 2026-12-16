import React from "react";
import { Text, View, type NativeSyntheticEvent, type TextLayoutEventData, type TextStyle as RNTextStyle } from "react-native";

import { useTextFont } from "../../fonts/fontStore";
import {
  GLOW,
  SHADOW,
  TEXT_BOX_RADIUS,
  TEXT_PAD_X,
  TEXT_PAD_Y,
  displayText,
  resolveEffect,
  resolveTextColors,
  type TextStyle,
} from "./textStyles";

interface StyledTextProps {
  text: string;
  style: TextStyle;
  /** Font size in pixels. */
  fontPx: number;
  maxWidth?: number;
  /** Draw the box (off in the text editor, which draws its own around the input). */
  withBox?: boolean;
  /** Dims the whole text (the editor's placeholder). */
  opacity?: number;
  onTextLayout?: (e: NativeSyntheticEvent<TextLayoutEventData>) => void;
}

/** Points around a circle of radius r: React Native has no text stroke, so the outline is copies. */
function outlineOffsets(r: number) {
  const n = r > 3 ? 16 : 8;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { dx: Math.cos(a) * r, dy: Math.sin(a) * r };
  });
}

/**
 * Draws a text item with its font, weight, italic, colours, box, outline, shadow / glow,
 * letter spacing, line height and case. bakeOverlays draws the same thing into the export.
 */
const StyledText: React.FC<StyledTextProps> = ({ text, style, fontPx, maxWidth, withBox = true, opacity, onTextLayout }) => {
  const fontFamily = useTextFont(style.fontId, style.fontWeight, style.italic);
  const colors = resolveTextColors(style.color, style.background);
  const effect = resolveEffect(style, colors.text);
  const outlinePx = (style.outlineWidth ?? 0) * fontPx;
  const content = displayText(text, style.uppercase);

  const base: RNTextStyle = {
    fontFamily,
    fontSize: fontPx,
    textAlign: style.alignment,
    letterSpacing: (style.letterSpacing ?? 0) * fontPx,
    ...(style.lineHeight ? { lineHeight: style.lineHeight * fontPx } : null),
    ...(maxWidth ? { maxWidth } : null),
  };

  // Copies are laid out in the main text's box (2px slack so a rounding difference never re-wraps).
  const copy = (dx: number, dy: number): RNTextStyle => ({
    ...base,
    maxWidth: undefined,
    position: "absolute",
    left: dx,
    top: dy,
    right: -dx - 2,
    bottom: -dy,
  });

  const effectStyle: RNTextStyle | null = effect
    ? effect.kind === "shadow"
      ? {
          color: outlinePx > 0 ? style.outlineColor ?? "#000000" : colors.text,
          textShadowColor: effect.color,
          textShadowOffset: { width: SHADOW.offset * fontPx, height: SHADOW.offset * fontPx },
          textShadowRadius: SHADOW.radius * fontPx,
        }
      : {
          color: effect.color,
          textShadowColor: effect.color,
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: GLOW.radius * fontPx,
        }
    : null;

  return (
    <View
      style={[
        withBox &&
          colors.box && {
            backgroundColor: colors.box,
            borderRadius: fontPx * TEXT_BOX_RADIUS,
            paddingHorizontal: fontPx * TEXT_PAD_X,
            paddingVertical: fontPx * TEXT_PAD_Y,
          },
        opacity !== undefined && { opacity },
      ]}
    >
      <View>
        {effectStyle && (
          <Text allowFontScaling={false} style={[copy(0, 0), effectStyle]}>
            {content}
          </Text>
        )}
        {outlinePx > 0 &&
          outlineOffsets(outlinePx).map(({ dx, dy }, i) => (
            <Text key={i} allowFontScaling={false} style={[copy(dx, dy), { color: style.outlineColor ?? "#000000" }]}>
              {content}
            </Text>
          ))}
        {/* Part of the picture, so ignore the system font scale (export can't apply it). */}
        <Text allowFontScaling={false} style={[base, { color: colors.text }]} onTextLayout={onTextLayout}>
          {content}
        </Text>
      </View>
    </View>
  );
};

export default StyledText;
