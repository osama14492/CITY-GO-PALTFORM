-- Add optional merchant presentation and operations settings without rewriting existing rows.
ALTER TABLE "Merchant"
  ADD COLUMN "logoUrl" TEXT,
  ADD COLUMN "coverUrl" TEXT,
  ADD COLUMN "openingHours" JSONB;

CREATE TABLE "_MerchantToServiceArea" (
  "A" UUID NOT NULL,
  "B" UUID NOT NULL
);
CREATE UNIQUE INDEX "_MerchantToServiceArea_AB_unique" ON "_MerchantToServiceArea"("A", "B");
CREATE INDEX "_MerchantToServiceArea_B_index" ON "_MerchantToServiceArea"("B");
ALTER TABLE "_MerchantToServiceArea"
  ADD CONSTRAINT "_MerchantToServiceArea_A_fkey"
  FOREIGN KEY ("A") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_MerchantToServiceArea"
  ADD CONSTRAINT "_MerchantToServiceArea_B_fkey"
  FOREIGN KEY ("B") REFERENCES "ServiceArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
