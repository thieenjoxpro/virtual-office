-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "zoneX" SET DEFAULT 0,
ALTER COLUMN "zoneY" SET DEFAULT 0,
ALTER COLUMN "zoneW" SET DEFAULT 0,
ALTER COLUMN "zoneH" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "auto" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "title" TEXT,
ALTER COLUMN "deskX" SET DEFAULT 0,
ALTER COLUMN "deskY" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "branch" TEXT,
ADD COLUMN     "workspace" TEXT;

-- CreateTable
CREATE TABLE "WorkspaceBinding" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "worktree" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceBinding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceBinding_key_key" ON "WorkspaceBinding"("key");

-- CreateIndex
CREATE INDEX "WorkspaceBinding_memberId_idx" ON "WorkspaceBinding"("memberId");

-- AddForeignKey
ALTER TABLE "WorkspaceBinding" ADD CONSTRAINT "WorkspaceBinding_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

