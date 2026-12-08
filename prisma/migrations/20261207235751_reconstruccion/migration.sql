-- CreateEnum
CREATE TYPE "RebuildKind" AS ENUM ('GESTION', 'MATERIAL', 'TRABAJO', 'EQUIPAMIENTO', 'DINERO', 'OTRO');

-- CreateEnum
CREATE TYPE "RebuildStatus" AS ENUM ('PENDIENTE', 'EN_CURSO', 'COMPROMETIDO', 'RESUELTO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "RebuildOfferStatus" AS ENUM ('OFRECIDO', 'CONFIRMADO', 'RECIBIDO', 'CANCELADO');

-- CreateTable
CREATE TABLE "Rebuild" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "story" TEXT NOT NULL,
    "activityId" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "targetDate" TIMESTAMP(3),
    "goalAmount" DECIMAL(12,2),
    "contact" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Rebuild_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RebuildItem" (
    "id" TEXT NOT NULL,
    "rebuildId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "kind" "RebuildKind" NOT NULL DEFAULT 'OTRO',
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "qty" TEXT,
    "estimatedCost" DECIMAL(12,2),
    "owner" TEXT,
    "dueDate" TIMESTAMP(3),
    "status" "RebuildStatus" NOT NULL DEFAULT 'PENDIENTE',
    "order" INTEGER NOT NULL DEFAULT 0,
    "public" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RebuildItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RebuildOffer" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "memberId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "note" TEXT,
    "amount" DECIMAL(12,2),
    "status" "RebuildOfferStatus" NOT NULL DEFAULT 'OFRECIDO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RebuildOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Rebuild_slug_key" ON "Rebuild"("slug");

-- CreateIndex
CREATE INDEX "RebuildItem_rebuildId_order_idx" ON "RebuildItem"("rebuildId", "order");

-- CreateIndex
CREATE INDEX "RebuildOffer_itemId_idx" ON "RebuildOffer"("itemId");

-- AddForeignKey
ALTER TABLE "Rebuild" ADD CONSTRAINT "Rebuild_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RebuildItem" ADD CONSTRAINT "RebuildItem_rebuildId_fkey" FOREIGN KEY ("rebuildId") REFERENCES "Rebuild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RebuildOffer" ADD CONSTRAINT "RebuildOffer_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "RebuildItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RebuildOffer" ADD CONSTRAINT "RebuildOffer_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
