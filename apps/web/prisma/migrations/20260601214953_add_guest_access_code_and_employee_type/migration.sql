/*
  Warnings:

  - Added the required column `accessCode` to the `GuestMeal` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Employee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "qrCode" TEXT NOT NULL,
    "pin" TEXT,
    "mustChangePin" BOOLEAN NOT NULL DEFAULT true,
    "employeeType" TEXT NOT NULL DEFAULT 'KARYAWAN',
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Employee" ("createdAt", "department", "employeeId", "id", "isActive", "mustChangePin", "name", "pin", "position", "qrCode", "updatedAt", "userId") SELECT "createdAt", "department", "employeeId", "id", "isActive", "mustChangePin", "name", "pin", "position", "qrCode", "updatedAt", "userId" FROM "Employee";
DROP TABLE "Employee";
ALTER TABLE "new_Employee" RENAME TO "Employee";
CREATE UNIQUE INDEX "Employee_employeeId_key" ON "Employee"("employeeId");
CREATE UNIQUE INDEX "Employee_qrCode_key" ON "Employee"("qrCode");
CREATE UNIQUE INDEX "Employee_userId_key" ON "Employee"("userId");
CREATE TABLE "new_GuestMeal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "purpose" TEXT,
    "phone" TEXT,
    "accessCode" TEXT NOT NULL,
    "qrCode" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "mealSessionId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "qrGeneratedAt" DATETIME,
    "isUsed" BOOLEAN NOT NULL DEFAULT false,
    "usedAt" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuestMeal_mealSessionId_fkey" FOREIGN KEY ("mealSessionId") REFERENCES "MealSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_GuestMeal" ("company", "createdAt", "createdById", "date", "id", "isUsed", "mealSessionId", "name", "notes", "purpose", "qrCode", "usedAt") SELECT "company", "createdAt", "createdById", "date", "id", "isUsed", "mealSessionId", "name", "notes", "purpose", "qrCode", "usedAt" FROM "GuestMeal";
DROP TABLE "GuestMeal";
ALTER TABLE "new_GuestMeal" RENAME TO "GuestMeal";
CREATE UNIQUE INDEX "GuestMeal_accessCode_key" ON "GuestMeal"("accessCode");
CREATE UNIQUE INDEX "GuestMeal_qrCode_key" ON "GuestMeal"("qrCode");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
