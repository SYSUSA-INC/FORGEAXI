"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { auth, unstable_update } from "@/auth";
import { recordAudit } from "@/lib/audit-log";
import { log } from "@/lib/log";
import { roleIn } from "@/lib/session-environment";

/**
 * BL-ACCESS-REQUEST phase 1 — the picker's choice. Only a person past the
 * second step with no environment yet may choose, and only one they are an
 * active member of (the token refresh checks the membership again). The
 * id is the choice itself, checked against the person's own memberships;
 * it is never trusted on its own.
 */
export async function chooseEnvironmentAction(input: {
  environmentId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await auth();
  const me = session?.user;
  if (!me?.id || me.mfa !== "ok") return { ok: false, error: "Sign in again." };
  if (me.organizationId) return { ok: false, error: "This session is already in an environment. Switch environment from the account menu." };

  const environmentId = String(input?.environmentId ?? "").trim();
  const role = environmentId ? await roleIn(me.id, environmentId) : null;
  if (!role) return { ok: false, error: "That environment is not open to you." };

  await db.update(users).set({ lastOrganizationId: environmentId }).where(eq(users.id, me.id));
  await unstable_update({ environmentId } as Record<string, unknown>);

  // Audited in the chosen environment; the environment the person came
  // from (if any) is left out, so one environment's trail never names another.
  await recordAudit({
    organizationId: environmentId,
    actor: { userId: me.id, email: me.email },
    action: "session.environment_selected",
    resourceType: "user",
    resourceId: me.id,
    metadata: { role },
  });
  log.info("[auth]", "environment selected", { userId: me.id });
  return { ok: true };
}
