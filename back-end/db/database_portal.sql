-- Esquema consolidado do portal, incluindo as migrations ate
-- 20261222120000-ensure-administrator-email-unique.js.
-- Referencia para criacao das tabelas em um banco vazio previamente selecionado.
-- Nao atualiza tabelas existentes nem registra o historico do SequelizeMeta.
-- Para instalar/atualizar pelo Sequelize CLI, use npm run db:migrate em back-end
-- em vez de importar este arquivo. Dados sao gerados/gerenciados pela aplicacao.

create table `administrators` (
    `id` char(36) not null,
    `name` varchar(255) not null,
    `email` varchar(320) not null,
    `hashPassword` varchar(255) not null,
    `role` enum('ADMIN', 'SUPER_ADMIN') not null,
    `active` boolean not null,
    `createdAt` date not null,
    `profile_picture` varchar(2048) default null,
    `deactivatedAt` datetime(3) default null,
    `reactivatedAt` datetime(3) default null,
    `reactivatedBy` char(36) default null,
    `mustResetPassword` boolean not null default false,
    `anonymizedAt` datetime(3) default null,
    primary key (`id`),
    unique key `administrators_unique` (`email`),
    key `administrators_reactivated_by_fk` (`reactivatedBy`),
    constraint `administrators_reactivated_by_fk` foreign key (`reactivatedBy`) references `administrators` (`id`) on delete restrict on update cascade
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

create table `events` (
    `id` char(36) not null,
    `title` varchar(255) not null,
    `date` date not null,
    `description` varchar(1000) default null,
    `startAt` time not null,
    `endAt` time not null,
    `localAddress` varchar(255) not null,
    `localLatitude` decimal(10,8) default null,
    `localLongitude` decimal(11,8) default null,
    `state` enum('PENDING', 'CANCELED', 'CONCLUDED', 'RESCHEDULED', 'HAPPENING') not null,
    `bannerImage` varchar(2048) default null,
    `createdAt` datetime(6) not null default current_timestamp(6),
    `administratorId` char(36) default null,
    primary key (`id`),
    key `events_date_idx` (`date`),
    key `events_administrators_FK` (`administratorId`),
    constraint `events_administrators_FK` foreign key (`administratorId`) references `administrators` (`id`)
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

create table `monthly_fair_dates` (
    `scheduledDate` date not null primary key,
    `manuallyDeleted` boolean not null default false
)engine = InnoDB;

-- Historico compartilhado: preservado mesmo quando o evento e excluido.
create table `event_locations` (
    `id` int unsigned not null auto_increment,
    `address` varchar(255) not null,
    `latitude` decimal(9,6) not null,
    `longitude` decimal(10,6) not null,
    `lastUsedAt` datetime(6) not null,
    primary key (`id`),
    unique key `event_locations_coordinates` (`latitude`, `longitude`),
    key `event_locations_recent` (`lastUsedAt`)
)engine = InnoDB;

create table `images` (
    `id` char(36) not null,
    `imageUrl` varchar(2048) not null,
    `description` varchar(1000) default null,
    `eventId` char(36) not null,
    primary key (`id`),
    key `images_events_FK` (`eventId`),
    constraint `images_events_FK` foreign key (`eventId`) references `events` (`id`)
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

create table `businessInfo` (
    `id` char(36) not null,
    `instagramAccount` varchar(64) default null,
    `whatsappNumber` varchar(20) default null,
    `businessEmail` varchar(320) default null,
    `businessHours` varchar(255) not null,
    `description` varchar(2000) default null, 
    `updatedAt` datetime(3) not null,
    primary key (`id`)
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

create table `message` (
    `id` char(36) not null,
    `name` varchar(255) not null,
    `email` varchar(320) default null,
    `phone` varchar(20) default null,
    `subject` enum('DOUBT', 'SUGGESTION', 'COMPLAINT', 'PARTNERSHIP', 'OTHER') not null,
    `message` varchar(1500) not null,
    `submitDate` timestamp not null,
    `title` varchar(255) not null,
    `isRead` boolean not null default false,
    primary key (`id`)
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

create table `refresh_tokens` (
    `id` char(36) not null,
    `adminId` char(36) not null,
    `tokenHash` varchar(281) not null,
    `createdAt` date not null,
    `expiresAt` datetime not null,
    `revokedAt` date default null,
    `sessionId` char(36) default null,
    `replacedByTokenId` char(36) default null,
    `rotatedAt` datetime(3) default null,
    primary key (`id`),
    key `refreshTokens_administrators_FK` (`adminId`),
    key `refreshTokens_session_idx` (`sessionId`),
    constraint `refreshTokens_administrators_FK` foreign key (`adminId`) references `administrators` (`id`)
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

create table `password_reset_tokens` (
    `adminId` char(36) not null,
    `tokenHash` char(64) not null,
    `passwordHashAtRequest` varchar(255) not null,
    `emailAtRequest` varchar(320) not null,
    `createdAt` datetime not null,
    `expiresAt` datetime not null,
    primary key (`adminId`),
    unique key `password_reset_token_hash` (`tokenHash`),
    constraint `passwordReset_administrators_FK` foreign key (`adminId`) references `administrators` (`id`) on delete cascade
)engine = InnoDB default CHARSET = utf8mb4 collate = utf8mb4_general_ci;

-- Historico administrativo preservado apos a exclusao do registro de origem.
CREATE TABLE admin_action_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    occurredAt DATETIME(3) NOT NULL,
    actorId CHAR(36) NOT NULL,
    actorName VARCHAR(255) NOT NULL,
    resource VARCHAR(16) NOT NULL,
    targetId CHAR(36) NOT NULL,
    targetLabel TEXT NULL,
    action VARCHAR(16) NOT NULL,
    beforeValues JSON NULL,
    afterValues JSON NULL,
    INDEX admin_action_history_occurred_at (occurredAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Estado dos limites de requisicoes compartilhado entre instancias da API.
create table `rate_limit_buckets` (
    `bucket_key` varchar(64) not null,
    `tokens` double not null,
    `updated_at_ms` bigint unsigned not null,
    `expires_at_ms` bigint unsigned not null,
    primary key (`bucket_key`),
    key `rate_limit_buckets_expiry` (`expires_at_ms`)
)engine = InnoDB;
