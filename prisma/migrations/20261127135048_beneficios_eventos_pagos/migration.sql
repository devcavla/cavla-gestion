-- CreateEnum
CREATE TYPE "EventKind" AS ENUM ('ASAMBLEA', 'EVENTO', 'COMPETENCIA', 'JORNADA_TRABAJO', 'CAPACITACION', 'OTRO');

-- CreateEnum
CREATE TYPE "SignupStatus" AS ENUM ('ANOTADO', 'CONFIRMADO', 'CANCELADO');

-- AlterTable
ALTER TABLE "ClubInfo" ADD COLUMN     "brioNote" TEXT,
ADD COLUMN     "brioUrl" TEXT;

-- CreateTable
CREATE TABLE "Benefit" (
    "id" TEXT NOT NULL,
    "business" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "howTo" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "whatsapp" TEXT,
    "instagram" TEXT,
    "website" TEXT,
    "imageFileId" TEXT,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Benefit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubEvent" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "EventKind" NOT NULL DEFAULT 'EVENTO',
    "summary" TEXT,
    "description" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3),
    "location" TEXT,
    "activityId" TEXT,
    "imageFileId" TEXT,
    "needsVolunteers" BOOLEAN NOT NULL DEFAULT false,
    "volunteersNeeded" INTEGER,
    "volunteerCall" TEXT,
    "volunteerRoles" TEXT[],
    "facilityId" TEXT,
    "linkUrl" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClubEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventSignup" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "memberId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "role" TEXT,
    "note" TEXT,
    "status" "SignupStatus" NOT NULL DEFAULT 'ANOTADO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventSignup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Benefit_active_featured_idx" ON "Benefit"("active", "featured");

-- CreateIndex
CREATE INDEX "ClubEvent_published_startAt_idx" ON "ClubEvent"("published", "startAt");

-- CreateIndex
CREATE INDEX "EventSignup_eventId_status_idx" ON "EventSignup"("eventId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EventSignup_eventId_memberId_key" ON "EventSignup"("eventId", "memberId");

-- AddForeignKey
ALTER TABLE "ClubEvent" ADD CONSTRAINT "ClubEvent_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubEvent" ADD CONSTRAINT "ClubEvent_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventSignup" ADD CONSTRAINT "EventSignup_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ClubEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventSignup" ADD CONSTRAINT "EventSignup_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
