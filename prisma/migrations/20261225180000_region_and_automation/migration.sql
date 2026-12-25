-- Only adds columns, so old rows stay as they are and the running version keeps
-- working. A fixed default is stored once, so no row is rewritten.
ALTER TABLE "Click"
  ADD COLUMN "region" VARCHAR(3),
  ADD COLUMN "networkHash" CHAR(43),
  ADD COLUMN "automated" BOOLEAN NOT NULL DEFAULT false;
