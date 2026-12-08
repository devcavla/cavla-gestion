-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'RECHAZADA');

-- AlterTable
ALTER TABLE "ActivityGroup" ADD COLUMN     "selfEnroll" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "note" TEXT,
ADD COLUMN     "requestedById" TEXT,
ADD COLUMN     "status" "EnrollmentStatus" NOT NULL DEFAULT 'CONFIRMADA';

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "emergencyContact" TEXT,
ADD COLUMN     "healthNotes" TEXT;

-- CreateIndex
CREATE INDEX "Enrollment_status_idx" ON "Enrollment"("status");
