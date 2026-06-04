-- CreateTable
CREATE TABLE "CateringOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "mealSessionId" TEXT NOT NULL,
    "orderedQty" INTEGER NOT NULL,
    "confirmedQty" INTEGER,
    "deliveredQty" INTEGER,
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

-- CreateIndex
CREATE UNIQUE INDEX "CateringOrder_date_mealSessionId_key" ON "CateringOrder"("date", "mealSessionId");
