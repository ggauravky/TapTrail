-- CreateTable
CREATE TABLE "AssistantUse" (
    "keyId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "tool" VARCHAR(24) NOT NULL,
    "ownerId" TEXT NOT NULL,
    "app" VARCHAR(24) NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "links" INTEGER NOT NULL DEFAULT 0,
    "sent" BIGINT NOT NULL DEFAULT 0,
    "received" BIGINT NOT NULL DEFAULT 0,
    "ms" BIGINT NOT NULL DEFAULT 0,
    "slowest" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AssistantUse_pkey" PRIMARY KEY ("keyId","day","tool")
);

-- CreateIndex
CREATE INDEX "AssistantUse_ownerId_day_idx" ON "AssistantUse"("ownerId", "day");

-- CreateIndex
CREATE INDEX "AssistantUse_day_idx" ON "AssistantUse"("day");

-- AddForeignKey
ALTER TABLE "AssistantUse" ADD CONSTRAINT "AssistantUse_keyId_fkey" FOREIGN KEY ("keyId") REFERENCES "ApiKey"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistantUse" ADD CONSTRAINT "AssistantUse_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
