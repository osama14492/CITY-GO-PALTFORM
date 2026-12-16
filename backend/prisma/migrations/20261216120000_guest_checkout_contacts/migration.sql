-- Guest checkout remains linked to a non-authenticatable internal customer record.
-- Existing customer accounts and orders retain their current values.
ALTER TABLE "User" ADD COLUMN "isGuest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Order" ADD COLUMN "guestName" TEXT;
ALTER TABLE "Order" ADD COLUMN "guestPhone" TEXT;
