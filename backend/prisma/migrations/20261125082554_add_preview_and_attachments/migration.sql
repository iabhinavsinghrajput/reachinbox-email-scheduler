-- AlterTable
ALTER TABLE `Email` ADD COLUMN `attachmentGroupId` VARCHAR(191) NULL,
    ADD COLUMN `previewUrl` TEXT NULL;

-- CreateTable
CREATE TABLE `AttachmentGroup` (
    `id` VARCHAR(191) NOT NULL,
    `files` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Email` ADD CONSTRAINT `Email_attachmentGroupId_fkey` FOREIGN KEY (`attachmentGroupId`) REFERENCES `AttachmentGroup`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
