-- CreateTable
CREATE TABLE "ClubInfo" (
    "id" TEXT NOT NULL DEFAULT 'club',
    "name" TEXT NOT NULL DEFAULT 'Club Andino Villa La Angostura',
    "shortName" TEXT NOT NULL DEFAULT 'CAVLA',
    "foundedYear" INTEGER,
    "motto" TEXT,
    "address" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "phone" TEXT,
    "whatsapp" TEXT,
    "email" TEXT,
    "instagram" TEXT,
    "facebook" TEXT,
    "website" TEXT,
    "officeHours" TEXT,
    "about" TEXT,
    "statuteFileId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClubInfo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubPhoto" (
    "id" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "caption" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClubPhoto_active_order_idx" ON "ClubPhoto"("active", "order");
