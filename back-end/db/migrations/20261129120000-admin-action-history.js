'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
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
          afterValues JSON NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('admin_action_history');
  },
};
