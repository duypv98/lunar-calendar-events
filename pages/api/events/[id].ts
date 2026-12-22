import { APIHandler, createHandler, ParseQuery } from "@/utils/nextApi";
import EventService from "@/lib/services/event";
import { getSessionUserId } from "@/lib/session";

export default createHandler(new APIHandler({
  patch: async (req, res) => {
    const userId = await getSessionUserId(req, res);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const id = ParseQuery.num(req.query.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID không hợp lệ" });
    const { input, error } = EventService.validate(req.body);
    if (error) return res.status(400).json({ error });
    const row = await EventService.update(userId, id, input);
    if (!row) return res.status(404).json({ error: "Không tìm thấy sự kiện" });
    return res.json(row);
  },
  del: async (req, res) => {
    const userId = await getSessionUserId(req, res);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const id = ParseQuery.num(req.query.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID không hợp lệ" });
    const removed = await EventService.remove(userId, id);
    if (!removed) return res.status(404).json({ error: "Không tìm thấy sự kiện" });
    return res.json({ id });
  }
}))
