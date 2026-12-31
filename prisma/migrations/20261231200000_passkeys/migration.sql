-- Passkeys, as the official Better Auth plugin keeps them. Only the public half of a key.
CREATE TABLE "AuthPasskey" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(60),
    "publicKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "credentialID" TEXT NOT NULL,
    "counter" INTEGER NOT NULL,
    "deviceType" TEXT NOT NULL,
    "backedUp" BOOLEAN NOT NULL,
    "transports" TEXT,
    "createdAt" TIMESTAMPTZ(3),
    "aaguid" TEXT,

    CONSTRAINT "AuthPasskey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthPasskey_credentialID_key" ON "AuthPasskey"("credentialID");

CREATE INDEX "AuthPasskey_userId_idx" ON "AuthPasskey"("userId");

ALTER TABLE "AuthPasskey" ADD CONSTRAINT "AuthPasskey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AuthUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
