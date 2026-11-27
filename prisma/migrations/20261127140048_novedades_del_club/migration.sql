-- CreateEnum
CREATE TYPE "UpdateStatus" AS ENUM ('PLANIFICADO', 'EN_CURSO', 'TERMINADO');

-- CreateTable
CREATE TABLE "ClubUpdate" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "body" TEXT,
    "activityId" TEXT,
    "status" "UpdateStatus" NOT NULL DEFAULT 'EN_CURSO',
    "happenedAt" TIMESTAMP(3) NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClubUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubUpdatePhoto" (
    "id" TEXT NOT NULL,
    "updateId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "caption" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ClubUpdatePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClubUpdate_published_happenedAt_idx" ON "ClubUpdate"("published", "happenedAt");

-- CreateIndex
CREATE INDEX "ClubUpdatePhoto_updateId_order_idx" ON "ClubUpdatePhoto"("updateId", "order");

-- AddForeignKey
ALTER TABLE "ClubUpdate" ADD CONSTRAINT "ClubUpdate_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubUpdatePhoto" ADD CONSTRAINT "ClubUpdatePhoto_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "ClubUpdate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
