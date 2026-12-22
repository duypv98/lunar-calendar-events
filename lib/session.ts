import { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export const getSessionUserId = async (req: NextApiRequest, res: NextApiResponse): Promise<number | null> => {
  const session = await getServerSession(req, res, authOptions);
  // @ts-ignore
  const userId = Number(session?.user?.id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
}
