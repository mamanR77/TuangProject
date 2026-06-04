-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CateringOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "mealSessionId" TEXT NOT NULL,
    "orderedQty" INTEGER NOT NULL,
    "confirmedQty" INTEGER,
    "deliveredQty" INTEGER,
    "qtyKantin" INTEGER NOT NULL DEFAULT 0,
    "qtyPos" INTEGER NOT NULL DEFAULT 0,
    "qtyWarehouse" INTEGER NOT NULL DEFAULT 0,
    "qtyAyam" INTEGER,
    "qtyIkan" INTEGER,
    "qtyDaging" INTEGER,
    "qtyTelur" INTEGER,
    "qtyLainnya" INTEGER,
    "lainnyaLabel" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "hrganotes" TEXT,
    "vendorNotes" TEXT,
    "checkerNotes" TEXT,
    "createdById" TEXT NOT NULL,
    "confirmedById" TEXT,
    "deliveredById" TEXT,
    "verifiedById" TEXT,
    "confirmedAt" DATETIME,
    "deliveredAt" DATETIME,
    "verifiedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CateringOrder_mealSessionId_fkey" FOREIGN KEY ("mealSessionId") REFERENCES "MealSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_CateringOrder" ("checkerNotes", "confirmedAt", "confirmedById", "confirmedQty", "createdAt", "createdById", "date", "deliveredAt", "deliveredById", "deliveredQty", "hrganotes", "id", "lainnyaLabel", "mealSessionId", "orderedQty", "qtyAyam", "qtyDaging", "qtyIkan", "qtyLainnya", "qtyTelur", "status", "updatedAt", "vendorNotes", "verifiedAt", "verifiedById") SELECT "checkerNotes", "confirmedAt", "confirmedById", "confirmedQty", "createdAt", "createdById", "date", "deliveredAt", "deliveredById", "deliveredQty", "hrganotes", "id", "lainnyaLabel", "mealSessionId", "orderedQty", "qtyAyam", "qtyDaging", "qtyIkan", "qtyLainnya", "qtyTelur", "status", "updatedAt", "vendorNotes", "verifiedAt", "verifiedById" FROM "CateringOrder";
DROP TABLE "CateringOrder";
ALTER TABLE "new_CateringOrder" RENAME TO "CateringOrder";
CREATE UNIQUE INDEX "CateringOrder_date_mealSessionId_key" ON "CateringOrder"("date", "mealSessionId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
