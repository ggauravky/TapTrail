-- AlterTable
ALTER TABLE "Click" ADD COLUMN     "source" VARCHAR(30);

-- AlterTable
ALTER TABLE "Link" ADD COLUMN     "clickLimit" INTEGER,
ADD COLUMN     "expiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "passwordHash" VARCHAR(200),
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

