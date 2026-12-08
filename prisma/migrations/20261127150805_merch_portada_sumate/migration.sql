-- CreateEnum
CREATE TYPE "MerchOrderStatus" AS ENUM ('PEDIDO', 'RESERVADO', 'ENTREGADO', 'CANCELADO');

-- AlterTable
ALTER TABLE "ClubInfo" ADD COLUMN     "joinFormUrl" TEXT,
ADD COLUMN     "joinIntro" TEXT,
ADD COLUMN     "joinWays" TEXT[];

-- AlterTable
ALTER TABLE "ClubPhoto" ADD COLUMN     "cover" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "MerchItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "price" DECIMAL(12,2),
    "sizes" TEXT[],
    "colors" TEXT[],
    "stockNote" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MerchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchPhoto" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "caption" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MerchPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchOrder" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "memberId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "size" TEXT,
    "color" TEXT,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "status" "MerchOrderStatus" NOT NULL DEFAULT 'PEDIDO',
    "amount" DECIMAL(12,2),
    "cashMovementId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MerchOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MerchItem_active_order_idx" ON "MerchItem"("active", "order");

-- CreateIndex
CREATE INDEX "MerchPhoto_itemId_order_idx" ON "MerchPhoto"("itemId", "order");

-- CreateIndex
CREATE INDEX "MerchOrder_status_createdAt_idx" ON "MerchOrder"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MerchOrder_itemId_idx" ON "MerchOrder"("itemId");

-- CreateIndex
CREATE INDEX "ClubPhoto_active_cover_order_idx" ON "ClubPhoto"("active", "cover", "order");

-- AddForeignKey
ALTER TABLE "MerchPhoto" ADD CONSTRAINT "MerchPhoto_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MerchItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchOrder" ADD CONSTRAINT "MerchOrder_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MerchItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchOrder" ADD CONSTRAINT "MerchOrder_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
