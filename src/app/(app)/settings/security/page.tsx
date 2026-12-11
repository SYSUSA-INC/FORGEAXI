import { PageHeader } from "@/components/ui/PageHeader";
import { requireAuth } from "@/lib/auth-helpers";
import { pendingEmailChange } from "@/lib/email-change-store";
import { getMfaStatus, missingMethodsOf } from "@/lib/mfa-store";
import { maskPhone } from "@/lib/phone-logic";
import { getPhoneStatus } from "@/lib/phone-store";
import { safeQuery } from "@/lib/schema-resilience";
import { smsConfigured } from "@/lib/sms";
import { PhonePanel } from "./PhonePanel";
import { SecurityPanel } from "./SecurityPanel";

export const dynamic = "force-dynamic";

/**
 * BL-STAB-8a-1 — Settings → Security: the signed-in person's second
 * factors and recovery codes. User-scoped, not tenant-scoped: it reads
 * nothing but the person's own rows.
 */
export default async function SecuritySettingsPage({ searchParams }: { searchParams: { low?: string; recovered?: string } }) {
  const user = await requireAuth();
  const status = await safeQuery(() => getMfaStatus(user.id), { factors: [], enrolledAt: null, recoveryCodesLeft: 0, available: false }, { tag: "settings.security" });
  // BL-STAB-8b-3 — a change of address waiting for the new inbox.
  const pending = await safeQuery(() => pendingEmailChange(user.id), null, { tag: "settings.security.pending-email" });
  // BL-MFA-RECOVERY — what the person still owes (a superadmin keeps a passkey and an app).
  const missing = await safeQuery(() => missingMethodsOf(user.id), [], { tag: "settings.security.missing" });
  // BL-STAB-8c part 1 — the mobile phone, only while text messages are switched on.
  const phone = smsConfigured() ? await safeQuery(() => getPhoneStatus(user.id), null, { tag: "settings.security.phone" }) : null;
  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="My sign-in"
        subtitle="Two-step sign-in: a passkey or an authenticator app, and recovery codes for when you lose them."
        meta={[
          { label: "Authenticators", value: String(status.factors.length) },
          { label: "Recovery codes left", value: String(status.recoveryCodesLeft) },
          { label: "Enrolled", value: status.enrolledAt ? status.enrolledAt.toISOString().slice(0, 10) : "—" },
        ]}
      />
      {searchParams.low === "1" ? (
        <p className="mb-4 rounded-md border border-brass/40 bg-brass/10 px-3 py-2 font-body text-[13px] text-text">
          You are running low on recovery codes. Replace them now so a lost phone does not lock you out.
        </p>
      ) : null}
      {searchParams.recovered === "1" ? (
        <p className="mb-4 rounded-md border border-brass/40 bg-brass/10 px-3 py-2 font-body text-[13px] text-text">
          You signed in with a recovery link. Replace what you lost now: add a new passkey or authenticator app, remove the one you can no longer use, and get new recovery codes.
        </p>
      ) : null}
      <SecurityPanel
        email={user.email ?? ""}
        factors={status.factors.map((f) => ({ id: f.id, kind: f.kind, label: f.label, createdAt: f.createdAt.toISOString().slice(0, 10), lastUsedAt: f.lastUsedAt ? f.lastUsedAt.toISOString().slice(0, 10) : null }))}
        recoveryCodesLeft={status.recoveryCodesLeft}
        available={status.available}
        pendingEmail={pending?.email ?? null}
        missing={missing}
      />
      {phone ? (
        <div className="mt-4 max-w-xl">
          <PhonePanel phone={phone.phone ? maskPhone(phone.phone) : null} verifiedOn={phone.verifiedAt ? phone.verifiedAt.toISOString().slice(0, 10) : null} pendingPhone={phone.pendingPhone ? maskPhone(phone.pendingPhone) : null} />
        </div>
      ) : null}
    </>
  );
}
