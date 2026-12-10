import {
  MIN_CAPTION,
  linesFromTranscript,
  nextCaptionSlot,
  nudgeCaption,
} from "@/components/VideoEditor/captionHelpers";

describe("linesFromTranscript", () => {
  it("uses the server's segment timings, clamped to the video", () => {
    const lines = linesFromTranscript(
      { segments: [{ text: " hello ", start: -1, end: 2 }, { text: "", start: 2, end: 3 }, { text: "bye", start: 3, end: 12 }] },
      10,
      1
    );
    expect(lines).toEqual([
      { id: "caption-1-0", text: "hello", startTime: 0, endTime: 2 },
      { id: "caption-1-1", text: "bye", startTime: 3, endTime: 10 },
    ]);
  });

  it("splits plain text into 6-word lines spread by word count", () => {
    const lines = linesFromTranscript({ caption: "one two three four five six seven eight nine" }, 9, 1);
    expect(lines.map((l) => l.text)).toEqual(["one two three four five six", "seven eight nine"]);
    expect(lines[0]).toMatchObject({ startTime: 0, endTime: 6 });
    expect(lines[1]).toMatchObject({ startTime: 6, endTime: 9 });
  });

  it("returns nothing when no speech was heard", () => {
    expect(linesFromTranscript({ caption: "   " }, 9, 1)).toEqual([]);
  });
});

describe("nextCaptionSlot", () => {
  it("starts at 0 when there are no captions", () => {
    expect(nextCaptionSlot([], 10)).toEqual({ startTime: 0, endTime: 2 });
  });
  it("goes right after the last caption", () => {
    expect(nextCaptionSlot([{ endTime: 3.2 }, { endTime: 1 }], 10)).toEqual({ startTime: 3.2, endTime: 5.2 });
  });
  it("stays inside the video when the captions already reach the end", () => {
    expect(nextCaptionSlot([{ endTime: 10 }], 10)).toEqual({ startTime: 8, endTime: 10 });
  });
});

describe("nudgeCaption", () => {
  const c = { id: "a", text: "x", startTime: 1, endTime: 2 };
  it("moves the start but keeps the minimum length", () => {
    expect(nudgeCaption(c, "startTime", -0.1, 10).startTime).toBe(0.9);
    expect(nudgeCaption(c, "startTime", 5, 10).startTime).toBe(2 - MIN_CAPTION);
    expect(nudgeCaption({ ...c, startTime: 0 }, "startTime", -0.1, 10).startTime).toBe(0);
  });
  it("moves the end but not past the video", () => {
    expect(nudgeCaption(c, "endTime", 0.1, 10).endTime).toBe(2.1);
    expect(nudgeCaption(c, "endTime", -5, 10).endTime).toBe(1 + MIN_CAPTION);
    expect(nudgeCaption({ ...c, endTime: 10 }, "endTime", 0.1, 10).endTime).toBe(10);
  });
});
