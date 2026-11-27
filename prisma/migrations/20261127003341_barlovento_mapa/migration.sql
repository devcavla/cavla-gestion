-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "endTime" TEXT,
ADD COLUMN     "startTime" TEXT;

-- AlterTable
ALTER TABLE "Facility" ADD COLUMN     "mapFileId" TEXT;

-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "mapX" DOUBLE PRECISION,
ADD COLUMN     "mapY" DOUBLE PRECISION;
