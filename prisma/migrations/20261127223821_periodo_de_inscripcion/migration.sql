-- AlterTable
ALTER TABLE "ActivityGroup" ADD COLUMN     "enrollFrom" TIMESTAMP(3),
ADD COLUMN     "enrollNote" TEXT,
ADD COLUMN     "enrollTo" TIMESTAMP(3);
