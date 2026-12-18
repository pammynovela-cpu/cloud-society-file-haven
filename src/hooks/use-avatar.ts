import { useQuery } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getProfile } from "@/lib/files/api";
import { isOwnAvatarPath, loadAvatarUrl } from "@/lib/files/avatar";

/** The signed-in person's profile photo, read from the path saved on their profile. */
export function useAvatar() {
  const user = useCurrentUser();
  const profile = useQuery({ queryKey: ["profile", user.id], queryFn: () => getProfile(user.id) });
  const saved = profile.data?.avatar_path;
  const path = isOwnAvatarPath(user.id, saved) ? saved : null;
  const photo = useQuery({
    queryKey: ["avatar", path],
    queryFn: () => loadAvatarUrl(path ?? ""),
    enabled: path !== null,
    staleTime: Infinity,
    retry: 1,
  });
  return {
    path,
    url: path ? (photo.data ?? null) : null,
    isLoading: profile.isLoading || (path !== null && photo.isLoading),
    isError: profile.isError || (path !== null && photo.isError),
  };
}
