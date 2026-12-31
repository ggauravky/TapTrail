-- What the broken link check found last, one row for each link at most. Nothing else changes.
CREATE TABLE "LinkCheck" (
    "linkId" UUID NOT NULL,
    "destination" VARCHAR(2048) NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "checkedAt" TIMESTAMPTZ(3),
    "result" VARCHAR(10),
    "reason" VARCHAR(20),
    "status" SMALLINT,
    "failedDays" SMALLINT NOT NULL DEFAULT 0,
    "failedOn" DATE,

    CONSTRAINT "LinkCheck_pkey" PRIMARY KEY ("linkId")
);

ALTER TABLE "LinkCheck" ADD CONSTRAINT "LinkCheck_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;
