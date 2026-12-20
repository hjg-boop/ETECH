-- Existing open counter orders retain their status and payment mode.
-- Assign a pickup code so they can complete through the new order board.
UPDATE "canteen_orders"
SET "pickupCode" = upper(substr(md5(random()::text || "id" || clock_timestamp()::text), 1, 8))
WHERE "pickupCode" IS NULL AND "status" IN ('placed', 'accepted', 'preparing', 'ready');
