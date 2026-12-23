-- Set when Clerk says the account was deleted. Its links stop working.
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);

-- One value per opened form, so sending it twice makes one link.
ALTER TABLE "Link" ADD COLUMN "requestKey" UUID;
CREATE UNIQUE INDEX "Link_ownerId_requestKey_key" ON "Link"("ownerId", "requestKey");

-- Short names that differ only in capitals are the same name. Prisma cannot
-- describe this index in schema.prisma; lib/links/by-code.ts searches with it.
CREATE UNIQUE INDEX "Link_code_lower_key" ON "Link" (lower("code"));
