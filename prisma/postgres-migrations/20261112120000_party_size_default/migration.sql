ALTER TABLE "Event" ALTER COLUMN "plusOneAllowed" SET DEFAULT true;
ALTER TABLE "Event" ALTER COLUMN "plusOneMax" SET DEFAULT 9;
UPDATE "Event"
SET "plusOneAllowed" = true,
    "plusOneMax" = 9
WHERE "plusOneAllowed" = false;
