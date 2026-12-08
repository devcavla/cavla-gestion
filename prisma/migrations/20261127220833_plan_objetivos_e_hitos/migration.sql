-- CreateEnum
CREATE TYPE "ObjectiveStatus" AS ENUM ('PROPUESTO', 'EN_CURSO', 'LOGRADO', 'PAUSADO', 'CANCELADO');

-- AlterTable
ALTER TABLE "ClubEvent" ADD COLUMN     "objectiveId" TEXT;

-- AlterTable
ALTER TABLE "ClubUpdate" ADD COLUMN     "milestone" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "objectiveId" TEXT;

-- CreateTable
CREATE TABLE "Objective" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "activityId" TEXT,
    "parentId" TEXT,
    "status" "ObjectiveStatus" NOT NULL DEFAULT 'PROPUESTO',
    "horizon" TEXT,
    "metric" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Objective_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Objective_code_key" ON "Objective"("code");

-- CreateIndex
CREATE INDEX "Objective_activityId_order_idx" ON "Objective"("activityId", "order");

-- CreateIndex
CREATE INDEX "ClubUpdate_activityId_happenedAt_idx" ON "ClubUpdate"("activityId", "happenedAt");

-- AddForeignKey
ALTER TABLE "Objective" ADD CONSTRAINT "Objective_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Objective" ADD CONSTRAINT "Objective_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Objective"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubEvent" ADD CONSTRAINT "ClubEvent_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "Objective"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubUpdate" ADD CONSTRAINT "ClubUpdate_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "Objective"("id") ON DELETE SET NULL ON UPDATE CASCADE;
