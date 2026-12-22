import { APIHandler, createHandler } from "@/utils/nextApi";
import UserService from "@/lib/services/user";
import { getSessionUserId } from "@/lib/session";
import { sendDirectMessage } from "@/lib/discord";
import { DiscordAPIError } from "discord.js";

const DISCORD_ERRORS: Record<number, string> = {
  50007: "Bot không thể nhắn tin cho bạn. Hãy vào chung server với bot và bật nhận tin nhắn riêng",
  10013: "Không tìm thấy người dùng Discord",
  50033: "Không tìm thấy người dùng Discord",
};

export default createHandler(new APIHandler({
  post: async (req, res) => {
    const userId = await getSessionUserId(req, res);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const profile = await UserService.getProfile(userId);
    if (!profile) return res.status(404).json({ error: "Không tìm thấy người dùng" });
    if (!profile.discord_id) return res.status(400).json({ error: "Bạn chưa lưu Discord ID" });
    try {
      await sendDirectMessage(profile.discord_id, `Tin nhắn thử từ Lunar Calendar cho ${profile.name} ✅`);
      return res.json({ ok: true });
    } catch (err) {
      const message = err instanceof DiscordAPIError && typeof err.code === "number" ? DISCORD_ERRORS[err.code] : undefined;
      if (message) return res.status(400).json({ error: message });
      console.error("[discord-test]", err);
      return res.status(500).json({ error: "Không gửi được tin nhắn Discord" });
    }
  }
}))
