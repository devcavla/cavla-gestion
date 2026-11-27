-- CreateEnum
CREATE TYPE "MapPointKind" AS ENUM ('BANO', 'CARTEL', 'ACCESO', 'ESTACIONAMIENTO', 'AGUA', 'BASURA', 'PRIMEROS_AUXILIOS', 'OTRO');

-- AlterTable
ALTER TABLE "Facility" ADD COLUMN     "address" TEXT,
ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "MapPoint" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "kind" "MapPointKind" NOT NULL,
    "label" TEXT NOT NULL,
    "notes" TEXT,
    "mapX" DOUBLE PRECISION NOT NULL,
    "mapY" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "MapPoint_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "MapPoint" ADD CONSTRAINT "MapPoint_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE CASCADE ON UPDATE CASCADE;
