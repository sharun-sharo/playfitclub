-- Marks workouts played on the free demo clock. Additive: existing rows are real runs (false).
ALTER TABLE "WorkoutSession" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
