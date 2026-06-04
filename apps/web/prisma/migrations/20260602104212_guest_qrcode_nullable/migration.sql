-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_GuestMeal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "purpose" TEXT,
    "phone" TEXT,
    "accessCode" TEXT NOT NULL,
    "qrCode" TEXT,
    "date" DATETIME NOT NULL,
    "mealSessionId" TEXT NOT NULL,
    "picName" TEXT,
    "picDepartment" TEXT,
    "createdById" TEXT NOT NULL,
    "qrGeneratedAt" DATETIME,
    "isUsed" BOOLEAN NOT NULL DEFAULT false,
    "usedAt" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuestMeal_mealSessionId_fkey" FOREIGN KEY ("mealSessionId") REFERENCES "MealSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_GuestMeal" ("accessCode", "company", "createdAt", "createdById", "date", "id", "isUsed", "mealSessionId", "name", "notes", "phone", "picDepartment", "picName", "purpose", "qrCode", "qrGeneratedAt", "usedAt") SELECT "accessCode", "company", "createdAt", "createdById", "date", "id", "isUsed", "mealSessionId", "name", "notes", "phone", "picDepartment", "picName", "purpose", "qrCode", "qrGeneratedAt", "usedAt" FROM "GuestMeal";
DROP TABLE "GuestMeal";
ALTER TABLE "new_GuestMeal" RENAME TO "GuestMeal";
CREATE UNIQUE INDEX "GuestMeal_accessCode_key" ON "GuestMeal"("accessCode");
CREATE UNIQUE INDEX "GuestMeal_qrCode_key" ON "GuestMeal"("qrCode");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
