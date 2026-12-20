ALTER TABLE "canteen_stock_changes" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'adjustment' CHECK ("kind" IN ('adjustment', 'wastage'));
