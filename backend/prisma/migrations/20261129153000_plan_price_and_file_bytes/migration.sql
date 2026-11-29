-- Server-owned plan price (checkout must not trust the client).
ALTER TABLE "Plan" ADD COLUMN "priceCents" INTEGER NOT NULL DEFAULT 0;

-- Private file bytes. Public /uploads is no longer the source of truth.
ALTER TABLE "FileObject" ADD COLUMN "content" BYTEA;
