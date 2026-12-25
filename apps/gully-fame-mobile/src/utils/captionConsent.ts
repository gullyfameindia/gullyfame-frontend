import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Making captions from speech sends the video to OpenAI, so the person is asked first. The
 * answer "Allow" is remembered on this phone until they log out; "Not now" is asked again next time.
 */
export const CAPTION_CONSENT_KEY = "captionsOpenAiAllowed";

export async function askCaptionConsent(): Promise<boolean> {
  if ((await AsyncStorage.getItem(CAPTION_CONSENT_KEY).catch(() => null)) === "true") return true;

  const allowed = await new Promise<boolean>((resolve) => {
    Alert.alert(
      "Send this video to OpenAI?",
      "To turn speech into captions, we send your video, with its sound, to OpenAI, a company outside GullyFame that may process it outside India. If you don't want this, tap Not now and type your captions instead.",
      [
        { text: "Not now", style: "cancel", onPress: () => resolve(false) },
        { text: "Allow", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
  if (allowed) await AsyncStorage.setItem(CAPTION_CONSENT_KEY, "true").catch(() => {});
  return allowed;
}
