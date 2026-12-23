-- Admin panel. Only adds: new tables, new columns and indexes.
-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('PHISHING', 'MALWARE', 'SPAM', 'ILLEGAL', 'OTHER');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "blockedAt" TIMESTAMPTZ(3),
ADD COLUMN     "lastActiveAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Link" ADD COLUMN     "blockedAt" TIMESTAMPTZ(3),
ADD COLUMN     "host" VARCHAR(255);

-- AlterTable
ALTER TABLE "DailyStat" ADD COLUMN     "bots" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "BlockedDomain" (
    "domain" VARCHAR(253) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlockedDomain_pkey" PRIMARY KEY ("domain")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "details" VARCHAR(1000),
    "destination" VARCHAR(2048) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAction" (
    "id" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "adminId" TEXT NOT NULL,
    "adminEmail" VARCHAR(320) NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "targetId" VARCHAR(255) NOT NULL,
    "target" VARCHAR(320) NOT NULL,

    CONSTRAINT "AdminAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Report_closedAt_id_idx" ON "Report"("closedAt", "id");

-- CreateIndex
CREATE INDEX "Report_linkId_idx" ON "Report"("linkId");

-- CreateIndex
CREATE INDEX "User_lastActiveAt_idx" ON "User"("lastActiveAt");

-- CreateIndex
CREATE INDEX "Link_host_idx" ON "Link"("host");

-- CreateIndex
CREATE INDEX "DailyStat_day_idx" ON "DailyStat"("day");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Fill in the two new columns for existing links and clicks. Nothing else changes.
UPDATE "Link" SET "host" = left(regexp_replace(substring("destination" from '^https?://(\[[^\]]+\]|[^/:?#]+)'), '\.$', ''), 255);

INSERT INTO "DailyStat" ("linkId", "day", "bots")
SELECT "linkId", ("clickedAt" AT TIME ZONE 'UTC')::date, count(*)::int
FROM "Click" WHERE "trafficType" <> 'HUMAN' GROUP BY 1, 2
ON CONFLICT ("linkId", "day") DO UPDATE SET "bots" = EXCLUDED."bots";
