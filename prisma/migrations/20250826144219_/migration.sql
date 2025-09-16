/*
  Warnings:

  - You are about to drop the column `createdAt` on the `vehicle` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[companyId,plate]` on the table `Vehicle` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX `Vehicle_plate_key` ON `vehicle`;

-- AlterTable
ALTER TABLE `vehicle` DROP COLUMN `createdAt`;

-- CreateIndex
CREATE UNIQUE INDEX `Vehicle_companyId_plate_key` ON `Vehicle`(`companyId`, `plate`);
