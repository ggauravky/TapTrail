-- Deleted links stay in the table. They stop working and disappear from their owner's pages.
ALTER TABLE "Link" ADD COLUMN "deletedAt" TIMESTAMPTZ(3), ADD COLUMN "deletedBy" TEXT;

-- Why an admin did something, in their own words.
ALTER TABLE "AdminAction" ADD COLUMN "reason" VarChar(500);
