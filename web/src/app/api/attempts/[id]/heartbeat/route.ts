import { z } from "zod";
import { handle, json } from "@/lib/http";
import { withAttempt } from "@/lib/attempt-route";
import { recordEvents, sectionOf } from "@/lib/attempts";
import type { Form } from "@/lib/types";

const Body = z.object({
  index: z.number().int().min(0).optional(),
  events: z.array(z.object({ kind: z.string().max(40), detail: z.string().max(300).optional() })).max(30).default([]),
});

/** Keeps the session alive, records integrity events and returns the authoritative clock. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/heartbeat">) => {
  const { id } = await ctx.params;
  const body = Body.parse(await req.json());
  return json(
    await withAttempt(req, id, async ({ tx, a, exam }) => {
      if (a.status === "in_progress" || a.status === "checkin") {
        const events = [...body.events];
        if (a.status === "in_progress" && a.last_seen_at) {
          const gap = Date.now() - new Date(a.last_seen_at).getTime();
          if (gap > 60_000) events.push({ kind: "connection_gap", detail: `No contact for ${Math.round(gap / 1000)} seconds` });
        }
        await recordEvents(tx, a, exam, events);
        if (a.status === "in_progress" && body.index !== undefined) {
          const form = a.form as Form;
          const sec = sectionOf(form, a.locked_before);
          if (sec && body.index >= a.locked_before && body.index < sec.end) {
            a.current_index = body.index;
            a.max_seen = Math.max(a.max_seen, body.index);
          }
        }
        if (a.status === "in_progress" || a.status === "checkin") {
          await tx`update attempts set last_seen_at = now(), current_index = ${a.current_index}, max_seen = ${a.max_seen}
                   where id = ${a.id}`;
        }
      }
      return {
        status: a.status,
        serverNow: Date.now(),
        deadline: a.deadline ? new Date(a.deadline).getTime() : null,
        strikes: a.strikes,
        maxStrikes: exam.max_strikes,
        lockedBefore: a.locked_before,
        revokedReason: a.revoked_reason,
      };
    }),
  );
});
