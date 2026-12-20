-- AlterTable
ALTER TABLE "payment_gateways" ADD COLUMN     "mode" TEXT;

-- AlterTable
ALTER TABLE "online_orders" ADD COLUMN     "gatewayFingerprint" TEXT,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'razorpay',
ADD COLUMN     "providerMode" TEXT;

-- AlterTable
ALTER TABLE "admission_payments" ADD COLUMN     "gatewayFingerprint" TEXT,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'razorpay',
ADD COLUMN     "providerMode" TEXT;

-- AlterTable
ALTER TABLE "canteen_topups" ADD COLUMN     "checkoutSession" TEXT,
ADD COLUMN     "gatewayFingerprint" TEXT,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'razorpay';

