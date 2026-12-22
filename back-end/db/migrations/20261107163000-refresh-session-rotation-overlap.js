'use strict';

const { DataTypes } = require('sequelize');
const indexName = 'refreshTokens_session_idx';

module.exports = {
  async up(queryInterface) {
    // TiDB needs sessionId to exist before adding its index. DDL can commit between steps.
    const columns = await queryInterface.describeTable('refresh_tokens');
    const types = {
      sessionId: DataTypes.CHAR(36),
      replacedByTokenId: DataTypes.CHAR(36),
      rotatedAt: DataTypes.DATE(3),
    };
    for (const [name, type] of Object.entries(types)) {
      if (!columns[name]) {
        await queryInterface.addColumn('refresh_tokens', name, { type, allowNull: true });
      }
    }

    const indexes = await queryInterface.showIndex('refresh_tokens');
    if (!indexes.some(index => index.name === indexName)) {
      await queryInterface.addIndex('refresh_tokens', ['sessionId'], { name: indexName });
    }
  },

  async down(queryInterface) {
    // Used tokens must not become usable again when their rotation metadata is removed.
    await queryInterface.sequelize.query('DELETE FROM refresh_tokens WHERE rotatedAt IS NOT NULL');
    await queryInterface.removeIndex('refresh_tokens', indexName);
    await queryInterface.sequelize.query(`ALTER TABLE refresh_tokens
      DROP COLUMN rotatedAt,
      DROP COLUMN replacedByTokenId,
      DROP COLUMN sessionId`);
  },
};
