-- Refused requests, as totals for each hour. No addresses and no visitor codes.
CREATE TABLE "SecurityCount" (
    "hour" TIMESTAMPTZ(3) NOT NULL,
    "kind" VARCHAR(30) NOT NULL,
    "userId" TEXT NOT NULL DEFAULT '',
    "count" INTEGER NOT NULL,

    CONSTRAINT "SecurityCount_pkey" PRIMARY KEY ("hour","kind","userId")
);

CREATE INDEX "SecurityCount_userId_hour_idx" ON "SecurityCount"("userId", "hour");

-- The emergency switches of the admin panel.
CREATE TABLE "Pause" (
    "name" VARCHAR(30) NOT NULL,
    "since" TIMESTAMPTZ(3),

    CONSTRAINT "Pause_pkey" PRIMARY KEY ("name")
);
