import pool from "../db";

export type ProfileInput = {
  name: string;
  discord_id: string | null;
};

export type Profile = ProfileInput & {
  id: number;
  account: string;
};

const DISCORD_ID_REGEX = /^\d{17,20}$/;
const PROFILE_COLUMNS = "id, account, name, discord_id";

export default class UserService {
  static validate(body: any): { input: ProfileInput; error?: undefined } | { input?: undefined; error: string } {
    if (!body || typeof body !== "object") return { error: "Dữ liệu không hợp lệ" };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return { error: "Tên là bắt buộc" };
    if (name.length > 100) return { error: "Tên tối đa 100 ký tự" };

    if (body.discord_id != null && typeof body.discord_id !== "string") return { error: "Discord ID không hợp lệ" };
    const discord_id = body.discord_id?.trim() || null;
    if (discord_id !== null && !DISCORD_ID_REGEX.test(discord_id)) return { error: "Discord ID không hợp lệ" };

    return { input: { name, discord_id } };
  }

  static async getProfile(userId: number): Promise<Profile | null> {
    const result = await pool.query(`SELECT ${PROFILE_COLUMNS} FROM users WHERE id = $1`, [userId]);
    return result.rows[0] ?? null;
  }

  static async updateProfile(userId: number, input: ProfileInput): Promise<Profile | null> {
    const result = await pool.query(
      `UPDATE users SET name = $2, discord_id = $3 WHERE id = $1 RETURNING ${PROFILE_COLUMNS}`,
      [userId, input.name, input.discord_id]
    );
    return result.rows[0] ?? null;
  }
}
