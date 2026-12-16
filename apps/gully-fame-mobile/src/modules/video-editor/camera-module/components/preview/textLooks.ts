import type { LookStyle, TextLookConfig } from "@/config/editorConfig";
import { familyIdForName } from "../../fonts/fontStore";
import type { TextStyle } from "./textStyles";

/** A one-tap combination of font and style from the admin panel. It only sets fields; everything stays editable. */
export interface TextLook {
  id: string;
  label: string;
  style: Partial<TextStyle>;
}

/** Everything a look resets when it doesn't set it, so looks don't pile on each other. */
const PLAIN: Partial<TextStyle> = {
  italic: false,
  outlineWidth: 0,
  effect: "none",
  effectColor: undefined,
  letterSpacing: 0,
  lineHeight: undefined,
  uppercase: false,
  background: "none",
};

function styleOfLook(look: LookStyle): Partial<TextStyle> {
  const { fontFamily, ...rest } = look;
  const style: Partial<TextStyle> = { ...PLAIN, ...rest };
  const fontId = familyIdForName(fontFamily);
  if (fontId) style.fontId = fontId;
  return style;
}

/** The admin's looks (App Content > Video Editor > Text looks), ready to apply to a draft. */
export const looksFromConfig = (looks: TextLookConfig[]): TextLook[] =>
  looks.map((l) => ({ id: l.id, label: l.label, style: styleOfLook(l.style) }));
