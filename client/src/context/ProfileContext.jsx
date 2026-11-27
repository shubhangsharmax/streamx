import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { getErrorMessage, setActiveProfileId } from "../lib/api";
import { useAuth } from "./AuthContext";

const STORAGE_KEY = "streamx.profile";

const ProfileContext = createContext(null);

function readStoredProfile() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function writeStoredProfile(profileId) {
  try {
    if (profileId) window.localStorage.setItem(STORAGE_KEY, profileId);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private browsing modes can refuse storage; the session still works.
  }
}

/**
 * Viewer profiles.
 *
 * A profile carries the parental-control limit, the display name and the
 * playback preferences. The active profile is remembered on the device and
 * sent with every API request so the server can filter the catalogue.
 */
export function ProfileProvider({ children }) {
  const { user, isAuthenticated, refreshProfile } = useAuth();
  const [activeId, setActiveId] = useState(() => readStoredProfile());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // The profile list lives on the account, so it is read straight from the
  // session instead of being copied into a second state.
  const profiles = useMemo(() => (isAuthenticated ? user?.profiles || [] : []), [isAuthenticated, user?.profiles]);

  const activeProfile = useMemo(
    () => profiles.find((profile) => profile.id === activeId) || profiles[0] || null,
    [profiles, activeId]
  );

  // Keep the stored choice and the request header in sync with the account.
  useEffect(() => {
    if (!isAuthenticated) {
      writeStoredProfile("");
      return;
    }
    const stored = readStoredProfile();
    if (stored !== (activeProfile?.id || "")) writeStoredProfile(activeProfile?.id || "");
  }, [isAuthenticated, activeProfile]);

  useEffect(() => {
    setActiveProfileId(activeProfile?.id || "");
  }, [activeProfile]);

  const refreshProfiles = useCallback(async () => {
    if (!isAuthenticated) return [];
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/profiles");
      await refreshProfile();
      return data.data || [];
    } catch (err) {
      setError(getErrorMessage(err, "Could not load profiles"));
      return [];
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, refreshProfile]);

  const selectProfile = useCallback((profileId) => {
    if (!profileId) return;
    setActiveId(profileId);
    writeStoredProfile(profileId);
  }, []);

  const verifyPin = useCallback(async (profileId, pin) => {
    const { data } = await api.post(`/profiles/${profileId}/pin`, { pin });
    return data.data;
  }, []);

  const createProfile = useCallback(
    async (payload) => {
      const { data } = await api.post("/profiles", payload);
      await refreshProfile();
      return data.data;
    },
    [refreshProfile]
  );

  const updateProfile = useCallback(
    async (profileId, payload) => {
      const { data } = await api.patch(`/profiles/${profileId}`, payload);
      await refreshProfile();
      return data.data;
    },
    [refreshProfile]
  );

  const deleteProfile = useCallback(
    async (profileId, payload) => {
      const { data } = await api.delete(`/profiles/${profileId}`, { data: payload || {} });
      await refreshProfile();
      setActiveId((current) => {
        if (current !== profileId) return current;
        const fallback = data.data.profiles?.[0]?.id || "";
        writeStoredProfile(fallback);
        return fallback;
      });
      return data.data;
    },
    [refreshProfile]
  );

  const value = useMemo(
    () => ({
      profiles,
      activeProfile,
      activeProfileId: activeProfile?.id || "",
      loading,
      error,
      isKids: Boolean(activeProfile?.isKids),
      maturityLimit: activeProfile?.maturityLimit || "all",
      refreshProfiles,
      selectProfile,
      verifyPin,
      createProfile,
      updateProfile,
      deleteProfile,
    }),
    [
      profiles,
      activeProfile,
      loading,
      error,
      refreshProfiles,
      selectProfile,
      verifyPin,
      createProfile,
      updateProfile,
      deleteProfile,
    ]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfiles() {
  const context = useContext(ProfileContext);
  if (!context) throw new Error("useProfiles must be used inside ProfileProvider");
  return context;
}

export { STORAGE_KEY as PROFILE_STORAGE_KEY };
export default ProfileContext;
