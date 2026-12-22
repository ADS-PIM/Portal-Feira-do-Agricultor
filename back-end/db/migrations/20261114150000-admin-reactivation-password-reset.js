'use strict';

const { DataTypes } = require('sequelize');
const constraintName = 'administrators_reactivated_by_fk';

module.exports = {
  async up(queryInterface) {
    // Add the foreign key separately so TiDB can resolve reactivatedBy.
    const columns = await queryInterface.describeTable('administrators');
    const definitions = {
      deactivatedAt: { type: DataTypes.DATE(3), allowNull: true },
      reactivatedAt: { type: DataTypes.DATE(3), allowNull: true },
      reactivatedBy: { type: DataTypes.CHAR(36), allowNull: true },
      mustResetPassword: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      anonymizedAt: { type: DataTypes.DATE(3), allowNull: true },
    };
    for (const [name, definition] of Object.entries(definitions)) {
      if (!columns[name]) {
        await queryInterface.addColumn('administrators', name, definition);
      }
    }

    const keys = await queryInterface.getForeignKeyReferencesForTable('administrators');
    if (!keys.some(key => key.constraintName === constraintName)) {
      await queryInterface.addConstraint('administrators', {
        name: constraintName,
        type: 'foreign key',
        fields: ['reactivatedBy'],
        references: { table: 'administrators', field: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      });
    }
  },

  async down(queryInterface) {
    await queryInterface.removeConstraint('administrators', constraintName);
    await queryInterface.sequelize.query(`ALTER TABLE administrators
      DROP COLUMN anonymizedAt,
      DROP COLUMN mustResetPassword,
      DROP COLUMN reactivatedBy,
      DROP COLUMN reactivatedAt,
      DROP COLUMN deactivatedAt`);
  },
};
