-- AlterTable
ALTER TABLE "GuestMeal" ADD COLUMN "picDepartment" TEXT;
ALTER TABLE "GuestMeal" ADD COLUMN "picName" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_MealClaim" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "mealSessionId" TEXT,
    "date" DATETIME NOT NULL,
    "claimedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scannedById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "rejectReason" TEXT,
    "notes" TEXT,
    CONSTRAINT "MealClaim_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MealClaim_mealSessionId_fkey" FOREIGN KEY ("mealSessionId") REFERENCES "MealSession" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_MealClaim" ("claimedAt", "date", "employeeId", "id", "mealSessionId", "notes", "rejectReason", "scannedById", "status") SELECT "claimedAt", "date", "employeeId", "id", "mealSessionId", "notes", "rejectReason", "scannedById", "status" FROM "MealClaim";
DROP TABLE "MealClaim";
ALTER TABLE "new_MealClaim" RENAME TO "MealClaim";
CREATE INDEX "MealClaim_date_idx" ON "MealClaim"("date");
CREATE INDEX "MealClaim_employeeId_idx" ON "MealClaim"("employeeId");
CREATE INDEX "MealClaim_employeeId_date_idx" ON "MealClaim"("employeeId", "date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
