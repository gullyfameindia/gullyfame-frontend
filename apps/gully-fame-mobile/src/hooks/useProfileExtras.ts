import { useEffect, useRef, useState } from "react";
import { FollowCounts, ProfileInsights, getFollowCounts, getProfileInsights } from "@/api/services/profileExtrasService";

/**
 * Follow counts and insights (own profile only) for a profile.
 *
 * The profile responses (GET user/profile and GET user/:id) already carry followersCount and
 * followingCount, so the follower/following list requests are only a fallback: pass
 * `needCounts: true` once the profile has finished loading without them.
 */
export function useProfileExtras(userId: string, isOwn: boolean, { needCounts = false }: { needCounts?: boolean } = {}) {
  const [followCounts, setFollowCounts] = useState<FollowCounts | null>(null);
  const [insights, setInsights] = useState<ProfileInsights | null>(null);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!userId || !isOwn) return;
    getProfileInsights()
      .catch(() => null)
      .then((stats) => {
        if (activeRef.current) setInsights(stats);
      });
  }, [userId, isOwn]);

  useEffect(() => {
    if (!userId || !needCounts) return;
    getFollowCounts(userId)
      .catch(() => null)
      .then((counts) => {
        if (activeRef.current) setFollowCounts(counts);
      });
  }, [userId, needCounts]);

  return { followCounts, insights };
}
