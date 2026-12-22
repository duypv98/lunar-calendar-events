import { REST, Routes } from "discord.js";

let rest: REST | null = null;

const getRest = () => {
  if (rest) return rest;
  const token = process.env.DISCORD_APP_TOKEN;
  if (!token) throw new Error("DISCORD_APP_TOKEN is not set");
  rest = new REST({ version: "10" }).setToken(token);
  return rest;
};

export const sendDirectMessage = async (discordId: string, content: string) => {
  const client = getRest();
  const channel = await client.post(Routes.userChannels(), { body: { recipient_id: discordId } }) as { id: string };
  await client.post(Routes.channelMessages(channel.id), { body: { content } });
};
