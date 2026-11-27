-- CreateEnum
CREATE TYPE "MooringStatus" AS ENUM ('ACTIVA', 'LIBERADA', 'BAJA');

-- AlterEnum
ALTER TYPE "FacilityKind" ADD VALUE 'MOORINGS';

-- AlterEnum
ALTER TYPE "UnitKind" ADD VALUE 'MOORING';

-- CreateTable
CREATE TABLE "MooringAssignment" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "season" TEXT NOT NULL,
    "memberId" TEXT,
    "holderName" TEXT NOT NULL,
    "holderDni" TEXT,
    "holderPhone" TEXT,
    "boatName" TEXT NOT NULL,
    "registration" TEXT,
    "length" TEXT,
    "beam" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "status" "MooringStatus" NOT NULL DEFAULT 'ACTIVA',
    "amount" DECIMAL(12,2),
    "cashMovementId" TEXT,
    "insuranceOk" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MooringAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MooringAssignment_unitId_season_idx" ON "MooringAssignment"("unitId", "season");

-- CreateIndex
CREATE INDEX "MooringAssignment_season_status_idx" ON "MooringAssignment"("season", "status");

-- AddForeignKey
ALTER TABLE "MooringAssignment" ADD CONSTRAINT "MooringAssignment_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MooringAssignment" ADD CONSTRAINT "MooringAssignment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
