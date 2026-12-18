import { useQuery } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getProfile } from "@/lib/files/api";
import { isOwnMediaPath, loadProfileMediaUrl, type ProfileMediaKind } from "@/lib/files/profile-media";

/** The signed-in person's photo or cover, read from the path saved on their profile. */
function useProfileMedia(kind: ProfileMediaKind) {
  const user = useCurrentUser();
  const profile = useQuery({ queryKey: ["profile", user.id], queryFn: () => getProfile(user.id) });
  const saved = kind === "avatar" ? profile.data?.avatar_path : profile.data?.banner_path;
  const path = isOwnMediaPath(kind, user.id, saved) ? saved : null;
  const image = useQuery({
    queryKey: ["profile-media", path],
    queryFn: () => loadProfileMediaUrl(path ?? ""),
    enabled: path !== null,
    staleTime: Infinity,
    retry: 1,
  });
  return {
    path,
    url: path ? (image.data ?? null) : null,
    isLoading: profile.isLoading || (path !== null && image.isLoading),
    isError: profile.isError || (path !== null && image.isError),
  };
}

export function useAvatar() {
  return useProfileMedia("avatar");
}

export function useBanner() {
  return useProfileMedia("banner");
}
