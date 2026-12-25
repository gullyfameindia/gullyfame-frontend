import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { askCaptionConsent } from "@/utils/captionConsent";

jest.mock("react-native", () => ({ Alert: { alert: jest.fn() } }));
jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const answer = (label: string) =>
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.text === label)?.onPress?.();
  });

describe("permission before a video goes to OpenAI", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it("names OpenAI, and Allow is remembered", async () => {
    const alert = answer("Allow");
    expect(await askCaptionConsent()).toBe(true);
    expect(alert.mock.calls[0].slice(0, 2).join(" ")).toContain("OpenAI");
    expect(await askCaptionConsent()).toBe(true);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("Not now sends nothing and is asked again next time", async () => {
    const alert = answer("Not now");
    expect(await askCaptionConsent()).toBe(false);
    expect(await askCaptionConsent()).toBe(false);
    expect(alert).toHaveBeenCalledTimes(2);
  });
});
