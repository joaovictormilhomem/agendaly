import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('configuracoes', (table) => {
      table.integer('confirmacao_cliente_horas').nullable()
    })

    this.schema.alterTable('agendamentos', (table) => {
      table.string('confirmacao_token', 64).nullable().unique()
      table.timestamp('confirmacao_solicitada_em', { useTz: true }).nullable()
      table.string('confirmacao_cliente', 20).nullable()
    })

    this.schema.raw(`
      DO $$
      DECLARE
        nome text;
      BEGIN
        SELECT c.conname INTO nome
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'user_notifications'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%kind%';
        IF nome IS NOT NULL THEN
          EXECUTE format('ALTER TABLE user_notifications DROP CONSTRAINT %I', nome);
          ALTER TABLE user_notifications ADD CONSTRAINT user_notifications_kind_check
            CHECK (kind IN (
              'BOOKING_CREATED',
              'SUPPORT_STATUS_CHANGED',
              'BOOKING_CLIENT_CONFIRMED',
              'BOOKING_CLIENT_CANCELLED'
            ));
        END IF;
      END $$;
    `)
  }

  async down() {
    this.schema.raw(`
      DO $$
      DECLARE
        nome text;
      BEGIN
        SELECT c.conname INTO nome
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'user_notifications'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%kind%';
        IF nome IS NOT NULL THEN
          EXECUTE format('ALTER TABLE user_notifications DROP CONSTRAINT %I', nome);
          ALTER TABLE user_notifications ADD CONSTRAINT user_notifications_kind_check
            CHECK (kind IN ('BOOKING_CREATED', 'SUPPORT_STATUS_CHANGED'));
        END IF;
      END $$;
    `)

    this.schema.alterTable('agendamentos', (table) => {
      table.dropColumn('confirmacao_token')
      table.dropColumn('confirmacao_solicitada_em')
      table.dropColumn('confirmacao_cliente')
    })

    this.schema.alterTable('configuracoes', (table) => {
      table.dropColumn('confirmacao_cliente_horas')
    })
  }
}
