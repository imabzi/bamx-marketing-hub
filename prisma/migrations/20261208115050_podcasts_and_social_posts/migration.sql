-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'LINKEDIN', 'YOUTUBE', 'FACEBOOK', 'X', 'TIKTOK');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ActivityAction" ADD VALUE 'PODCAST_CREATED';
ALTER TYPE "ActivityAction" ADD VALUE 'PODCAST_UPDATED';
ALTER TYPE "ActivityAction" ADD VALUE 'PODCAST_PUBLISHED';
ALTER TYPE "ActivityAction" ADD VALUE 'PODCAST_UNPUBLISHED';
ALTER TYPE "ActivityAction" ADD VALUE 'PODCAST_ARCHIVED';
ALTER TYPE "ActivityAction" ADD VALUE 'PODCAST_DELETED';
ALTER TYPE "ActivityAction" ADD VALUE 'SOCIAL_POST_CREATED';
ALTER TYPE "ActivityAction" ADD VALUE 'SOCIAL_POST_UPDATED';
ALTER TYPE "ActivityAction" ADD VALUE 'SOCIAL_POST_PUBLISHED';
ALTER TYPE "ActivityAction" ADD VALUE 'SOCIAL_POST_UNPUBLISHED';
ALTER TYPE "ActivityAction" ADD VALUE 'SOCIAL_POST_ARCHIVED';
ALTER TYPE "ActivityAction" ADD VALUE 'SOCIAL_POST_DELETED';

-- CreateTable
CREATE TABLE "Podcast" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "subtitle" TEXT,
    "guest" TEXT,
    "description" TEXT,
    "thumbnailKey" TEXT,
    "youtubeUrl" TEXT,
    "publicationDate" DATE,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Podcast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialPost" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL DEFAULT 'INSTAGRAM',
    "title" TEXT,
    "caption" TEXT,
    "imageKey" TEXT,
    "externalUrl" TEXT NOT NULL,
    "publicationDate" DATE,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Podcast_workspaceId_status_publicationDate_idx" ON "Podcast"("workspaceId", "status", "publicationDate");

-- CreateIndex
CREATE UNIQUE INDEX "Podcast_workspaceId_slug_key" ON "Podcast"("workspaceId", "slug");

-- CreateIndex
CREATE INDEX "SocialPost_workspaceId_status_publicationDate_idx" ON "SocialPost"("workspaceId", "status", "publicationDate");

-- AddForeignKey
ALTER TABLE "Podcast" ADD CONSTRAINT "Podcast_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Podcast" ADD CONSTRAINT "Podcast_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Podcast" ADD CONSTRAINT "Podcast_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
