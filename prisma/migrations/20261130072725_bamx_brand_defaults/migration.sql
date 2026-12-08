-- AlterTable
ALTER TABLE "Workspace" ALTER COLUMN "accentColor" SET DEFAULT '#B98266',
ALTER COLUMN "viewerBackground" SET DEFAULT '#F5F4F0';

-- Move workspaces still on the previous (untouched) defaults to the BAMX brand
-- palette. Colours an admin has customised are left alone.
UPDATE "Workspace" SET "accentColor" = '#B98266' WHERE lower("accentColor") = '#9a6a46';
UPDATE "Workspace" SET "viewerBackground" = '#F5F4F0' WHERE lower("viewerBackground") = '#efefec';
