-- AlterTable
ALTER TABLE `route` ADD COLUMN `completedAt` DATETIME(3) NULL,
    ADD COLUMN `notes` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('PENDING', 'COMPLETED') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `stop` ADD COLUMN `deliveredAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `RouteFile` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `routeId` INTEGER NOT NULL,
    `type` ENUM('INVOICE', 'RECEIPT', 'OTHER') NOT NULL DEFAULT 'RECEIPT',
    `originalName` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `size` INTEGER NOT NULL,
    `url` VARCHAR(191) NOT NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RouteFile_routeId_type_idx`(`routeId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Route_companyId_start_idx` ON `Route`(`companyId`, `start`);

-- AddForeignKey
ALTER TABLE `RouteFile` ADD CONSTRAINT `RouteFile_routeId_fkey` FOREIGN KEY (`routeId`) REFERENCES `Route`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER TABLE `stop` RENAME INDEX `Stop_routeId_fkey` TO `Stop_routeId_idx`;
