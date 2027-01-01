"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { fetchUserProfile } from "@/lib/auth";

export const PROFILE_UPDATED_EVENT = "bi:profile-updated";

// One request per signed-in session, shared by every avatar on the page.
let cachedToken: string | null = null;
let cachedRequest: Promise<string | null> | null = null;

const loadAvatar = (token: string) => {
  if (cachedToken !== token || !cachedRequest) {
    cachedToken = token;
    cachedRequest = fetchUserProfile(token)
      .then((profile: { avatar_url?: string | null }) => profile?.avatar_url || null)
      .catch(() => null);
  }
  return cachedRequest;
};

/** Tell every avatar that the profile photo changed (or was removed). */
export const announceAvatarChange = (avatarUrl: string | null) => {
  cachedRequest = Promise.resolve(avatarUrl);
  window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT, { detail: avatarUrl }));
};

/** The signed-in user's photo: their uploaded one, else their Google photo, else null. */
export function useMyAvatar() {
  const { data: session } = useSession();
  const token = session?.access_token;
  const [uploaded, setUploaded] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void loadAvatar(token).then((url) => {
      if (active) setUploaded(url);
    });
    const onChange = (event: Event) => setUploaded((event as CustomEvent<string | null>).detail);
    window.addEventListener(PROFILE_UPDATED_EVENT, onChange);
    return () => {
      active = false;
      window.removeEventListener(PROFILE_UPDATED_EVENT, onChange);
    };
  }, [token]);

  return (token ? uploaded : null) || session?.user?.image || null;
}
