/**
 * Forgot password: how the typed identifier is read (email vs mobile) and how the server's reply
 * decides where the app says the code went (SMS vs email). The API client is mocked.
 */
jest.mock("expo/virtual/env", () => ({ env: process.env }));

const mockApiPost = jest.fn();
jest.mock("../../api/client", () => ({
  apiPost: (...args: unknown[]) => mockApiPost(...args),
  apiPut: jest.fn(),
  setAuthToken: jest.fn(),
  toResult: async (fn: () => Promise<unknown>, message = "success") => {
    try {
      return { success: true, data: await fn(), message };
    } catch (e: any) {
      return { success: false, data: null, message: e?.message || "error" };
    }
  },
}));
jest.mock("../../api/services/userService", () => ({ getProfile: jest.fn(), updateProfile: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const auth = require("../../api/services/authService") as typeof import("../../api/services/authService");

describe("normalizeIdentifier", () => {
  it("reads an email and lower-cases it", () => {
    expect(auth.normalizeIdentifier("  Ravi@Example.COM ")).toEqual({ kind: "email", value: "ravi@example.com" });
  });

  it.each([
    ["9876543210", "9876543210"],
    ["98765 43210", "9876543210"],
    ["+91 98765-43210", "9876543210"],
    ["919876543210", "9876543210"],
    ["09876543210", "9876543210"],
  ])("reads %p as the mobile number %p", (input, expected) => {
    expect(auth.normalizeIdentifier(input)).toEqual({ kind: "mobile", value: expected });
  });

  it.each(["", "   ", "12345", "98765432101234", "abc", "ravi@", "ravi@example"])("rejects %p", (input) => {
    expect(auth.normalizeIdentifier(input)).toBeNull();
  });
});

describe("resetCodeDelivery", () => {
  const base = { txnId: "t1", expiresIn: 600 };

  it("uses the channel the server names", () => {
    expect(auth.resetCodeDelivery({ ...base, channel: "sms", mobile: "******3210", smsSent: true })).toEqual({
      channel: "sms",
      target: "******3210",
      delivered: true,
    });
  });

  it("treats a reply with only an email as email (current server)", () => {
    expect(auth.resetCodeDelivery({ ...base, email: "ra***@example.com", emailSent: true })).toEqual({
      channel: "email",
      target: "ra***@example.com",
      delivered: true,
    });
  });

  it("infers SMS from a masked mobile when channel is missing", () => {
    expect(auth.resetCodeDelivery({ ...base, mobile: "******3210" }).channel).toBe("sms");
  });

  it("reports a failed send", () => {
    expect(auth.resetCodeDelivery({ ...base, channel: "sms", mobile: "******3210", smsSent: false }).delivered).toBe(false);
    expect(auth.resetCodeDelivery({ ...base, email: "ra***@example.com", emailSent: false }).delivered).toBe(false);
  });
});

describe("resetDeliveryFailureMessage", () => {
  it("points an email failure to the SMS option", () => {
    expect(auth.resetDeliveryFailureMessage("email")).toMatch(/couldn't send the email.*mobile number/);
  });

  it("points an SMS failure to the email option", () => {
    expect(auth.resetDeliveryFailureMessage("sms")).toMatch(/couldn't send the SMS.*email address/);
  });
});

describe("validateNewPassword (shared by sign-up and reset)", () => {
  it("accepts a password with 6+ characters, an uppercase letter, a number and a special character", () => {
    expect(auth.validateNewPassword("Gully@1")).toEqual([]);
  });

  it("lists everything that is missing", () => {
    expect(auth.validateNewPassword("abc")).toEqual([
      "At least 6 characters",
      "One uppercase letter",
      "One number",
      "One special character",
    ]);
  });

  it.each([
    ["gully@123", "One uppercase letter"],
    ["Gully@abc", "One number"],
    ["Gully1234", "One special character"],
    ["G@1a", "At least 6 characters"],
  ])("rejects %p: %s", (pwd, missing) => {
    expect(auth.validateNewPassword(pwd)).toEqual([missing]);
  });
});

describe("forgotPassword request", () => {
  it("sends only the identifier, so the server picks the channel", async () => {
    mockApiPost.mockResolvedValue({ txnId: "t1", channel: "sms", mobile: "******3210", smsSent: true, expiresIn: 600 });
    await auth.authService.forgotPassword("9876543210");
    expect(mockApiPost).toHaveBeenCalledWith("auth/forgot-password", { userId: "9876543210" }, { skipAuth: true });
  });
});
