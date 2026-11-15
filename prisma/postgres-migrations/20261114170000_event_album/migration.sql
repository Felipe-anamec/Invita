ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "guestsCanAddAlbumPhotos" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Comment" ADD COLUMN IF NOT EXISTS "scope" TEXT NOT NULL DEFAULT 'event';
ALTER TABLE "Comment" ADD COLUMN IF NOT EXISTS "photoId" TEXT;
CREATE INDEX IF NOT EXISTS "Comment_photoId_idx" ON "Comment"("photoId");
CREATE INDEX IF NOT EXISTS "Comment_eventId_scope_idx" ON "Comment"("eventId", "scope");
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Comment_photoId_fkey'
  ) THEN
    ALTER TABLE "Comment"
      ADD CONSTRAINT "Comment_photoId_fkey"
      FOREIGN KEY ("photoId") REFERENCES "EventPhoto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
