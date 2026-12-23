"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { Prisma } from "@/lib/generated/prisma/client";
import { clearCache } from "@/lib/links/cache";
import { checkAlias, isReserved, randomCode } from "@/lib/links/code";
import { checkDestination } from "@/lib/links/destination";
import { hasErrors, readOptions, type OptionErrors } from "@/lib/links/options";
import { getOwnLink } from "@/lib/links/queries";
import { hashPassword } from "@/lib/security/password";
import { allowed } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: OptionErrors & { destination?: string; alias?: string };
  /** Changes on every reply, so the form can fetch a new Turnstile token. */
  at?: number;
};

const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

const TOO_FAST = "That was a lot of changes at once. Wait a minute, then try again.";
const OFFLINE = "TapTrail could not save this. Try again in a moment.";
const SLOW_CACHE = "Saved. Visitors may still get the old result for up to ten minutes.";

function isDuplicate(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

type NewLink = Pick<
  Prisma.LinkUncheckedCreateInput,
  "ownerId" | "destination" | "tags" | "expiresAt" | "clickLimit" | "passwordHash"
>;

async function insertLink(link: NewLink, alias: string | null) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = alias ?? randomCode();
    if (!alias && isReserved(code)) continue;
    try {
      return await db().link.create({
        data: { ...link, code, isCustom: alias !== null },
        select: { id: true, code: true },
      });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      if (alias) return null;
    }
  }
  throw new Error("No free random code after five tries");
}

export async function createLink(_: FormState, data: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const fail = (state: FormState): FormState => ({ ...state, at: Date.now() });

  const destination = checkDestination(text(data, "destination"), env().NEXT_PUBLIC_APP_URL);
  const alias = text(data, "alias").trim() ? checkAlias(text(data, "alias")) : null;
  const { options, errors } = readOptions(data, new Date());
  if (!destination.ok || (alias && !alias.ok) || hasErrors(errors)) {
    return fail({
      errors: {
        ...errors,
        destination: destination.ok ? undefined : destination.error,
        alias: alias && !alias.ok ? alias.error : undefined,
      },
    });
  }

  let link: Awaited<ReturnType<typeof insertLink>>;
  try {
    const [minute, day] = await Promise.all([
      allowed("createMinute", userId),
      allowed("createDay", userId),
    ]);
    if (!minute) return fail({ message: TOO_FAST });
    if (!day) return fail({ message: "You reached today’s limit of 200 new links." });

    // Ad blockers and some networks stop the browser check. Those people can
    // still create links, only fewer of them.
    if (!(await verifyTurnstile(text(data, "cf-turnstile-response")))) {
      const [uncheckedMinute, uncheckedDay] = await Promise.all([
        allowed("uncheckedMinute", userId),
        allowed("uncheckedDay", userId),
      ]);
      if (!uncheckedMinute) return fail({ message: TOO_FAST });
      if (!uncheckedDay) {
        return fail({
          message:
            "You reached today’s limit of 30 new links without the browser check. To add more, allow challenges.cloudflare.com in your ad blocker.",
        });
      }
    }

    await db().user.upsert({ where: { id: userId }, create: { id: userId }, update: {} });
    const { password, ...rest } = options;
    link = await insertLink(
      {
        ...rest,
        ownerId: userId,
        destination: destination.value,
        passwordHash: password ? await hashPassword(password) : null,
      },
      alias?.value ?? null,
    );
  } catch (error) {
    console.error("Create link failed:", error instanceof Error ? error.name : "unknown");
    return fail({ message: OFFLINE });
  }
  if (!link) return fail({ errors: { alias: "This name is taken. Choose another." } });

  // An earlier visit to this code may have cached "no such link".
  await clearCache(link.code);
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/links/${link.id}`);
}

type OwnLink = NonNullable<Awaited<ReturnType<typeof getOwnLink>>>;
type Change = { data: Prisma.LinkUpdateManyMutationInput } | { errors: FormState["errors"] };

async function change(
  id: string,
  prepare: (link: OwnLink) => Change | Promise<Change>,
  done: string,
): Promise<FormState> {
  const userId = await requireUserId();
  try {
    if (!(await allowed("change", userId))) return { message: TOO_FAST, at: Date.now() };
    const link = await getOwnLink(userId, id);
    if (!link) return { message: "This link no longer exists.", at: Date.now() };

    const next = await prepare(link);
    if ("errors" in next) return { errors: next.errors, at: Date.now() };
    await db().link.updateMany({ where: { id: link.id, ownerId: userId }, data: next.data });
    const cleared = await clearCache(link.code);
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: cleared ? done : SLOW_CACHE, at: Date.now() };
  } catch (error) {
    console.error("Change link failed:", error instanceof Error ? error.name : "unknown");
    return { message: OFFLINE, at: Date.now() };
  }
}

export async function updateLink(id: string, _: FormState, data: FormData): Promise<FormState> {
  return change(
    String(id),
    async (link) => {
      const destination = checkDestination(text(data, "destination"), env().NEXT_PUBLIC_APP_URL);
      const { options, errors } = readOptions(data, new Date(), link);
      if (!destination.ok || hasErrors(errors)) {
        return {
          errors: { ...errors, destination: destination.ok ? undefined : destination.error },
        };
      }
      const { password, ...rest } = options;
      return {
        data: {
          ...rest,
          destination: destination.value,
          // Left out when undefined, which keeps the current password.
          passwordHash: password ? await hashPassword(password) : password,
        },
      };
    },
    "Changes saved.",
  );
}

export async function setLinkActive(id: string, active: boolean): Promise<FormState> {
  return change(
    String(id),
    () => ({ data: { disabledAt: active === true ? null : new Date() } }),
    active === true ? "Link is on." : "Link is off.",
  );
}
