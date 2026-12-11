import type { Request } from "firebase-functions/https";
import * as z from "zod";

import { notificationRoutine, notificationToken } from "../notification-schema";

const MAX_SYNC_ROUTINES = 100;

const syncRoutine = notificationRoutine.extend({
  title: notificationRoutine.shape.title.refine(
    (value) => value.length <= 200,
  ),
  daysOfWeek: notificationRoutine.shape.daysOfWeek.max(8),
});

const syncRequest = z.strictObject({
  token: notificationToken,
  routines: z.array(syncRoutine).max(MAX_SYNC_ROUTINES),
});

export const parseSyncRequestBody = (req: Request) =>
  syncRequest.safeParse(req.body);

export const isPostMethod = (method: string): boolean => method === "POST";
