import { useCallback, useState } from "react";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { addText, updateText } from "@/store/slices/editorSlice";
import type { TextDraft } from "./TextEditorOverlay";
import { DEFAULT_TEXT_SIZE, styleOfText, textFieldsOfStyle } from "./textStyles";
import { getEditorConfig } from "@/config/editorConfig";
import { DEFAULT_FAMILY_ID, familyIdForName } from "../../fonts/fontStore";

/** The first text's style: the admin's default font (App Content > Video Editor), white, centred. */
function firstStyle(): Omit<TextDraft, "text"> {
  const def = getEditorConfig().text.defaultFont;
  return {
    fontId: familyIdForName(def?.family) ?? DEFAULT_FAMILY_ID,
    fontWeight: def?.weight ?? 700,
    color: "#FFFFFF",
    background: "none",
    alignment: "center",
  };
}

/** New text starts in the style used last (for this app session). */
let lastStyle: Omit<TextDraft, "text"> | null = null;

/** Add / edit text items in the shared editorSlice (used by the preview screen and the editor). */
export function useTextEditing(startTime = 0) {
  const dispatch = useAppDispatch();
  const texts = useAppSelector((state) => state.editor.texts);
  const [editor, setEditor] = useState<{ id: string | null; draft: TextDraft } | null>(null);

  /** Opens the text editor for a new item; `text` pre-fills it (used by the editor's Paste). */
  const openNew = useCallback(
    (text?: string) =>
      setEditor({ id: null, draft: { ...(lastStyle ?? firstStyle()), text: typeof text === "string" ? text : "" } }),
    []
  );

  const openEdit = useCallback(
    (id: string) => {
      const t = texts.find((item) => item.id === id);
      if (!t) return;
      setEditor({ id, draft: { text: t.text, ...styleOfText(t) } });
    },
    [texts]
  );

  const finish = useCallback(
    (draft: TextDraft) => {
      const { text, ...style } = draft;
      lastStyle = style;
      const fields = { text, ...textFieldsOfStyle(style) };
      if (editor?.id) {
        dispatch(updateText({ id: editor.id, updates: fields }));
      } else {
        dispatch(
          addText({
            id: `text-${Date.now()}`,
            type: "text",
            ...fields,
            color: style.color,
            x: 0.5,
            y: 0.45,
            fontSize: DEFAULT_TEXT_SIZE,
            scale: 1,
            rotation: 0,
            opacity: 1,
            startTime,
            endTime: null,
          })
        );
      }
      setEditor(null);
    },
    [editor, dispatch, startTime]
  );

  const cancel = useCallback(() => setEditor(null), []);

  /** Every change in the editor: the canvas draws the draft, so it shows on the media at once. */
  const setDraft = useCallback((draft: TextDraft) => setEditor((e) => (e ? { ...e, draft } : e)), []);

  return { editor, openNew, openEdit, finish, cancel, setDraft };
}
