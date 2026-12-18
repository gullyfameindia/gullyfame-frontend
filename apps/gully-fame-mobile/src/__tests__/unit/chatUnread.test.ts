/** Home message icon: the unread summary from GET chat/unread-count, cleaned up. */
const mockApiGet = jest.fn();
jest.mock("@/api/client", () => ({
  apiGet: (...a: unknown[]) => mockApiGet(...a),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
  toResult: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getUnreadChatSummary } = require("@/api/services/chatService") as typeof import("@/api/services/chatService");

it("reads the server's counts", async () => {
  mockApiGet.mockResolvedValue({ chats: 2, messages: 5 });
  await expect(getUnreadChatSummary()).resolves.toEqual({ chats: 2, messages: 5 });
  expect(mockApiGet).toHaveBeenCalledWith("chat/unread-count");
});

it("treats missing or bad values as zero (the icon stays dark)", async () => {
  mockApiGet.mockResolvedValue({ chats: "3", messages: -1 });
  await expect(getUnreadChatSummary()).resolves.toEqual({ chats: 0, messages: 0 });
  mockApiGet.mockResolvedValue(null);
  await expect(getUnreadChatSummary()).resolves.toEqual({ chats: 0, messages: 0 });
});
