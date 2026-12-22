import type { Profile, ProfileInput } from "@/lib/services/user";
import { get, patch, post } from "@/utils/fetcher";
import { getNextEndpoint } from "@/utils/nextApi";

export type { Profile, ProfileInput };

export const apiGetProfile = async (): Promise<Profile> => {
  const { data } = await get({
    endpoint: getNextEndpoint("/api/users/me"),
    withCredentials: true
  });
  return data;
}

export const apiSendDiscordTest = async (): Promise<{ ok: true }> => {
  const { data } = await post({
    endpoint: getNextEndpoint("/api/users/me/discord-test"),
    withCredentials: true
  });
  return data;
}

export const apiUpdateProfile = async (input: ProfileInput): Promise<Profile> => {
  const { data } = await patch({
    endpoint: getNextEndpoint("/api/users/me"),
    body: input,
    withCredentials: true
  });
  return data;
}
