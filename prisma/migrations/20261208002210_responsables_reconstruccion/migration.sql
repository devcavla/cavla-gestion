-- CreateTable
CREATE TABLE "RebuildContact" (
    "id" TEXT NOT NULL,
    "rebuildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "role" TEXT,
    "public" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RebuildContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RebuildContact_rebuildId_order_idx" ON "RebuildContact"("rebuildId", "order");

-- AddForeignKey
ALTER TABLE "RebuildContact" ADD CONSTRAINT "RebuildContact_rebuildId_fkey" FOREIGN KEY ("rebuildId") REFERENCES "Rebuild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
