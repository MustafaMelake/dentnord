-- Service video (additive only: new nullable columns, a unique index on videoKey, and a poster FK).
-- Code from before this migration keeps working: it never reads or writes these columns.
-- AlterTable
ALTER TABLE "service" ADD COLUMN     "videoContentType" TEXT,
ADD COLUMN     "videoKey" TEXT,
ADD COLUMN     "videoPosterId" TEXT,
ADD COLUMN     "videoSizeBytes" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "service_videoKey_key" ON "service"("videoKey");

-- CreateIndex
CREATE INDEX "service_videoPosterId_idx" ON "service"("videoPosterId");

-- AddForeignKey
ALTER TABLE "service" ADD CONSTRAINT "service_videoPosterId_fkey" FOREIGN KEY ("videoPosterId") REFERENCES "media_asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

