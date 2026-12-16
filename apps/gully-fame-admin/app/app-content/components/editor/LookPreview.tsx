'use client';

import type { CSSProperties } from 'react';
import type { LookStyle } from '@/lib/editorContent';
import { SAMPLE_FRAME } from './ui';

const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

/**
 * Approximates how the app draws a text look (same colour rules as the app's textStyles.ts):
 * solid box = box in the colour with black/white text, translucent = dark box, outline and
 * shadow/glow as fractions of the font size.
 */
export default function LookPreview({ style, text = 'Gully Fame', size = 28 }: { style: LookStyle; text?: string; size?: number }) {
  const color = style.color ?? '#FFFFFF';
  const bg = style.background ?? 'none';
  const textColor = bg === 'solid' ? (isLight(color) ? '#000000' : '#FFFFFF') : color;
  const box = bg === 'solid' ? color : bg === 'translucent' ? 'rgba(0,0,0,0.55)' : 'transparent';

  const shadows: string[] = [];
  if (style.effect === 'shadow') shadows.push(`0 ${size * 0.06}px ${size * 0.12}px ${style.effectColor ?? 'rgba(0,0,0,0.75)'}`);
  if (style.effect === 'glow') {
    const g = style.effectColor ?? textColor;
    shadows.push(`0 0 ${size * 0.35}px ${g}`, `0 0 ${size * 0.18}px ${g}`);
  }

  const css: CSSProperties = {
    fontFamily: style.fontFamily ? `"${style.fontFamily}", sans-serif` : 'sans-serif',
    fontWeight: style.fontWeight ?? 400,
    fontStyle: style.italic ? 'italic' : 'normal',
    fontSize: size,
    color: textColor,
    background: box,
    letterSpacing: style.letterSpacing ? `${style.letterSpacing}em` : undefined,
    lineHeight: style.lineHeight ?? 1.2,
    textTransform: style.uppercase ? 'uppercase' : 'none',
    textShadow: shadows.join(', ') || undefined,
    WebkitTextStroke: style.outlineWidth ? `${style.outlineWidth * size * 2}px ${style.outlineColor ?? '#000000'}` : undefined,
    paintOrder: 'stroke fill',
    padding: box === 'transparent' ? 0 : `${size * 0.15}px ${size * 0.3}px`,
    borderRadius: size * 0.3,
    textAlign: 'center',
    whiteSpace: 'pre-wrap',
  };

  return (
    <div className="flex h-28 items-center justify-center overflow-hidden rounded-md px-2" style={{ background: SAMPLE_FRAME }}>
      <span style={css}>{text}</span>
    </div>
  );
}
