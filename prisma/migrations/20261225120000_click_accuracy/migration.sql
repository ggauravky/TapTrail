-- Only adds columns, so old rows stay as they are and the running version keeps
-- working while the new one is deployed.

-- Empty for clicks from before this migration.
ALTER TABLE "Click" ADD COLUMN "browser" VARCHAR(30);
ALTER TABLE "Click" ADD COLUMN "os" VARCHAR(30);

-- One random value per visit, so saving it again cannot count it twice.
ALTER TABLE "Click" ADD COLUMN "visitId" UUID;
CREATE UNIQUE INDEX "Click_visitId_key" ON "Click"("visitId");

-- Visits left out because too many came from one network at once.
ALTER TABLE "DailyStat" ADD COLUMN "skipped" INTEGER NOT NULL DEFAULT 0;
