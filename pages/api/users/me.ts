import { APIHandler, createHandler } from "@/utils/nextApi";
import UserService from "@/lib/services/user";
import { getSessionUserId } from "@/lib/session";

export default createHandler(new APIHandler({
  get: async (req, res) => {
    const userId = await getSessionUserId(req, res);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const profile = await UserService.getProfile(userId);
    if (!profile) return res.status(404).json({ error: "Không tìm thấy người dùng" });
    return res.json(profile);
  },
  patch: async (req, res) => {
    const userId = await getSessionUserId(req, res);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const { input, error } = UserService.validate(req.body);
    if (error) return res.status(400).json({ error });
    const profile = await UserService.updateProfile(userId, input);
    if (!profile) return res.status(404).json({ error: "Không tìm thấy người dùng" });
    return res.json(profile);
  }
}))
