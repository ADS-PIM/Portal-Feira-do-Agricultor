'use strict';

module.exports = {
  async up(queryInterface) {
    // The named attribute in the initial migration did not always create an index.
    const indexes = await queryInterface.showIndex('administrators');
    const uniqueEmail = indexes.some(index =>
      index.unique && index.fields.length === 1 &&
      index.fields[0].attribute === 'email' && !index.fields[0].length
    );
    if (!uniqueEmail) {
      await queryInterface.addIndex('administrators', ['email'], {
        name: 'administrators_unique',
        unique: true,
      });
    }
  },

  async down() {
    // Email uniqueness belongs to the initial schema and may predate this repair.
  },
};
