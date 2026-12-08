/**
 * Chat presence: how server reports are stored, and the "Online" / "Last seen …" wording.
 */
import { applyPresence, getPresence, presenceLabel, resetPresence } from "../../api/services/presenceStore";

describe("applyPresence", () => {
  beforeEach(() => resetPresence());

  it("stores a single report and an array of reports", () => {
    applyPresence({ userId: "u1", online: true });
    applyPresence([
      { userId: "u2", online: false, lastSeenAt: "2026-12-08T10:00:00.000Z" },
      { userId: "u3", online: true, lastSeenAt: null },
    ]);
    expect(getPresence("u1")).toEqual({ online: true, lastSeenAt: null });
    expect(getPresence("u2")).toEqual({ online: false, lastSeenAt: "2026-12-08T10:00:00.000Z" });
    expect(getPresence("u3")?.online).toBe(true);
  });

  it("keeps the known last-seen time when a report leaves it out", () => {
    applyPresence({ userId: "u1", online: false, lastSeenAt: "2026-12-08T10:00:00.000Z" });
    applyPresence({ userId: "u1", online: true });
    applyPresence({ userId: "u1", online: false });
    expect(getPresence("u1")).toEqual({ online: false, lastSeenAt: "2026-12-08T10:00:00.000Z" });
  });

  it("ignores malformed reports", () => {
    applyPresence([{ userId: "", online: true }, { userId: "u9" } as any, null as any]);
    expect(getPresence("u9")).toBeNull();
  });

  it("knows nothing about people the server has not reported", () => {
    expect(getPresence("nobody")).toBeNull();
    expect(getPresence(null)).toBeNull();
  });
});

describe("presenceLabel", () => {
  const now = new Date(2026, 11, 8, 15, 0, 0); // 8 Dec 2026, 3:00 PM local
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const min = 60 * 1000;

  it("shows Online", () => {
    expect(presenceLabel({ online: true, lastSeenAt: ago(5 * min) }, now)).toBe("Online");
  });

  it("shows nothing when unknown or hidden", () => {
    expect(presenceLabel(null, now)).toBeNull();
    expect(presenceLabel({ online: false, lastSeenAt: null }, now)).toBeNull();
    expect(presenceLabel({ online: false, lastSeenAt: "not a date" }, now)).toBeNull();
  });

  it("uses minutes within the hour", () => {
    expect(presenceLabel({ online: false, lastSeenAt: ago(20 * 1000) }, now)).toBe("Last seen just now");
    expect(presenceLabel({ online: false, lastSeenAt: ago(5 * min) }, now)).toBe("Last seen 5m ago");
    expect(presenceLabel({ online: false, lastSeenAt: ago(59 * min) }, now)).toBe("Last seen 59m ago");
  });

  it("uses today / yesterday with the time", () => {
    expect(presenceLabel({ online: false, lastSeenAt: ago(3 * 60 * min) }, now)).toMatch(/^Last seen today at /);
    expect(presenceLabel({ online: false, lastSeenAt: ago(20 * 60 * min) }, now)).toMatch(/^Last seen yesterday at /);
  });

  it("uses the date for anything older", () => {
    const label = presenceLabel({ online: false, lastSeenAt: new Date(2026, 10, 23, 9, 0).toISOString() }, now);
    expect(label).toMatch(/^Last seen /);
    expect(label).not.toMatch(/today|yesterday|ago/);
  });
});
