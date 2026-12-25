/**
 * The creator's choices for a post ("Who can see", comments, sharing, saving, hidden counts, place):
 * what a new post and a reopened draft start with, and what other people get on the reel screen.
 */
jest.mock("expo/virtual/env", () => ({ env: process.env }));
jest.mock("../../api/client", () => ({ apiGet: jest.fn(), apiPost: jest.fn(), toResult: jest.fn(), API_BASE_URL: "https://api.test/" }));

import { toUiReel, type FeedReel } from "@/api/services/reelsService";
import { reelRules, settingsFromParam } from "@/utils/postSettings";

const feedReel = (more: Partial<FeedReel> = {}): FeedReel => ({
  _id: "65a000000000000000000001",
  video_url: "https://cdn/v.mp4",
  thumbnail_url: "",
  caption: "",
  createdAt: "2026-12-24T00:00:00.000Z",
  author: { _id: "u1", username: "asha", profile_picture_url: "", is_followed_by_me: false },
  music: { id: "", name: "" },
  stats: { votes: 0, comments: 2, shares: 0, saves: 1, tips: 0, likes: 5 },
  user_interactions: { has_voted: false, is_saved: false, has_tipped: false },
  ...more,
});

const EVERYTHING = {
  canComment: true,
  canShare: true,
  canSave: true,
  showLikes: true,
  showComments: true,
  showShares: true,
  showSaves: true,
  audience: "",
};

describe("post screen", () => {
  it("starts a new post for everyone, with comments on", () => {
    expect(settingsFromParam(undefined)).toEqual({
      visibility: "everyone",
      commentsOff: false,
      allowShare: true,
      allowSave: true,
      allowRemix: true,
      hideLikeCount: false,
      hideCommentCount: false,
      hideShareCount: false,
      hideSaveCount: false,
    });
  });

  it("brings back the choices of a draft, also when only some were saved", () => {
    const draft = settingsFromParam(JSON.stringify({ visibility: "private", commentsOff: true, allowShare: false }));
    expect(draft).toMatchObject({ visibility: "private", commentsOff: true, allowShare: false, allowSave: true });
    expect(settingsFromParam("{}")).toEqual(settingsFromParam(undefined));
    expect(settingsFromParam("not json")).toEqual(settingsFromParam(undefined));
  });
});

describe("reel screen", () => {
  it("shows everything for reels from an older server, which sends no choices", () => {
    const reel = toUiReel(feedReel());
    expect(reel.place).toBe("");
    expect(reelRules(reel.settings, false)).toEqual(EVERYTHING);
  });

  it("takes away from other people what the creator turned off, but not from the creator", () => {
    const { settings, place } = toUiReel(
      feedReel({
        location: "Bandra, Mumbai",
        settings: { allowShare: false, allowSave: false, hideLikeCount: true, hideCommentCount: true, hideShareCount: true, hideSaveCount: true },
      })
    );
    expect(place).toBe("Bandra, Mumbai");
    expect(reelRules(settings, false)).toEqual({
      ...EVERYTHING,
      canShare: false,
      canSave: false,
      showLikes: false,
      showComments: false,
      showShares: false,
      showSaves: false,
    });
    expect(reelRules(settings, true)).toEqual(EVERYTHING);
  });

  it("turns comments off for everyone, also for the creator", () => {
    const { settings } = toUiReel(feedReel({ settings: { commentsOff: true } }));
    expect(reelRules(settings, false).canComment).toBe(false);
    expect(reelRules(settings, true).canComment).toBe(false);
  });

  it("tells only the creator that a reel isn't public, and offers no link to a private one", () => {
    const followers = toUiReel(feedReel({ settings: { visibility: "followers" } })).settings;
    expect(reelRules(followers, true)).toEqual({ ...EVERYTHING, audience: "Followers only" });
    expect(reelRules(followers, false)).toEqual(EVERYTHING);
    const mine = toUiReel(feedReel({ settings: { visibility: "private" } })).settings;
    expect(reelRules(mine, true)).toEqual({ ...EVERYTHING, canShare: false, audience: "Only you" });
  });
});
