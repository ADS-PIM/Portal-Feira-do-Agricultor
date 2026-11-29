'use strict';

const index = 'admin_action_history_occurred_at';

module.exports = {
  async up(queryInterface) {
    await queryInterface.addIndex('admin_action_history', ['occurredAt'], { name: index });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('admin_action_history', index);
  },
};
