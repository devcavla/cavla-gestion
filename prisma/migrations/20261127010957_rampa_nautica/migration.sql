-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'REQUESTED';

-- AlterEnum
ALTER TYPE "FacilityKind" ADD VALUE 'RAMP';

-- AlterEnum
ALTER TYPE "RateConcept" ADD VALUE 'MANEUVER';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "details" JSONB,
ADD COLUMN     "insuranceOk" BOOLEAN NOT NULL DEFAULT false;
