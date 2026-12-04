import Link from "next/link";
import { signOut } from "@/auth";
import { RequestCompanyAccessButton } from "@/components/auth/RequestCompanyAccessButton";

type UserLike = {
  name?: string | null;
  email?: string | null;
  image?: string | null;
};

/**
 * `canSwitch` (BL-ACCESS-REQUEST phase 1): the person has more than one
 * environment. Switch environment ends this session and asks for the
 * password and the second step again (decision 9), then opens the picker.
 *
 * `canRequestCompany` (phase 2b part 2, design §4.2): the person's
 * verified address belongs to a company environment they are not in.
 */
export function UserMenu({
  user,
  canSwitch = false,
  canRequestCompany = false,
}: {
  user: UserLike | null;
  canSwitch?: boolean;
  canRequestCompany?: boolean;
}) {
  if (!user) {
    return (
      <Link
        href="/sign-in"
        className="flex items-center gap-2 rounded-full border border-layer/10 bg-layer/5 px-3 py-1 font-mono text-[11px] uppercase tracking-label text-text transition-colors hover:border-layer/20"
      >
        Sign in
      </Link>
    );
  }

  const label = user.name ?? user.email ?? "Account";
  const initials =
    (user.name ?? user.email ?? "?")
      .split(/\s+|@/)
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0]?.toUpperCase() ?? "")
      .join("") || "·";

  return (
    <div className="flex items-center gap-2 rounded-full border border-layer/10 bg-layer/5 px-2 py-1">
      {user.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.image}
          alt=""
          className="h-7 w-7 rounded-full"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span
          className="aur-brand-mark grid h-7 w-7 place-items-center rounded-full font-mono text-[10px] font-medium text-on-action"
        >
          {initials}
        </span>
      )}
      <div className="hidden pr-1 font-mono text-[10px] leading-tight sm:block">
        <div className="max-w-[10rem] truncate font-semibold text-text">
          {label}
        </div>
        <div className="text-muted">{user.email ?? "Signed in"}</div>
      </div>
      {canRequestCompany ? <RequestCompanyAccessButton /> : null}
      {canSwitch ? (
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/sign-in?switch=1" });
          }}
        >
          <button
            type="submit"
            title="Sign in again and choose another environment"
            className="ml-1 rounded-md border border-layer/10 bg-layer/[0.02] px-2 py-1 font-mono text-[10px] uppercase tracking-label text-muted transition-colors hover:border-layer/20 hover:text-text"
          >
            Switch environment
          </button>
        </form>
      ) : null}
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/sign-in" });
        }}
      >
        <button
          type="submit"
          className="ml-1 rounded-md border border-layer/10 bg-layer/[0.02] px-2 py-1 font-mono text-[10px] uppercase tracking-label text-muted transition-colors hover:border-layer/20 hover:text-text"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
