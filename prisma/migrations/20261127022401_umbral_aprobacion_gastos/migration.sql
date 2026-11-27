-- AlterTable
ALTER TABLE "Budget" ADD COLUMN     "autoApproveLimit" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "CashMovement" ADD COLUMN     "approval" "ApprovalState" NOT NULL DEFAULT 'AUTOMATICA',
ADD COLUMN     "approvalNote" TEXT,
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedById" TEXT;
