#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/64d4b64f45a5eed5da75f456d92729b2412d5c23b7d6f01bafaa8bdb542016de/contract';
import startContract from '../../snapshots/64d4b64f45a5eed5da75f456d92729b2412d5c23b7d6f01bafaa8bdb542016de/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/925d564393a8ce07a5aa8839ac3c3489eba95802e3e3bb7c9d9832327ec68971/contract';
import endContract from '../../snapshots/925d564393a8ce07a5aa8839ac3c3489eba95802e3e3bb7c9d9832327ec68971/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'conversations',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('request_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('traveller_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'countries',
        columns: [
          col('code', 'character(2)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 2 } },
          }),
          col('name_ar', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name_en', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['code']),
          checkExpression('countries_code_iso_2040fd6d', sql`code ~ '^[A-Z]{2}$'`),
          checkExpression(
            'countries_name_ar_present_10e2fd84',
            sql`char_length(btrim(name_ar)) > 0`,
          ),
          checkExpression(
            'countries_name_en_present_97bfaf6a',
            sql`char_length(btrim(name_en)) > 0`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'deals',
        columns: [
          col('conversation_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('delivery_date', 'date', {
            notNull: true,
            codecRef: { codecId: 'pg/date-string@1' },
          }),
          col('fee_minor', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('item_price_minor', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('deals_fee_non_negative_56a5bbb4', sql`fee_minor >= 0`),
          checkExpression('deals_item_price_positive_28c72b5e', sql`item_price_minor > 0`),
          checkExpression(
            'deals_status_check_56f8fe8d',
            sql`"status" IN ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'disputes',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('opened_by', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('order_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('resolution', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resolved_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('resolved_by', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('disputes_reason_present_eadafffc', sql`char_length(btrim(reason)) > 0`),
          checkExpression(
            'disputes_resolution_complete_936b04a2',
            sql`(resolved_at IS NULL AND resolved_by IS NULL AND resolution IS NULL) OR (resolved_at IS NOT NULL AND resolved_by IS NOT NULL AND resolution IS NOT NULL AND char_length(btrim(resolution)) > 0)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'id_verifications',
        columns: [
          col('consented_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('files_deleted_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id_back_key', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id_front_key', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('rejection_reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reviewed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('reviewed_by', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('selfie_key', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'id_verifications_review_matches_status_57c70e4a',
            sql`(status = 'PENDING' AND reviewed_at IS NULL AND reviewed_by IS NULL AND rejection_reason IS NULL) OR (status = 'APPROVED' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND rejection_reason IS NULL) OR (status IN ('REJECTED', 'REVOKED') AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND rejection_reason IS NOT NULL AND char_length(btrim(rejection_reason)) > 0)`,
          ),
          checkExpression(
            'id_verifications_status_check_4f4d1767',
            sql`"status" IN ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ledger_entries',
        columns: [
          col('account', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('amount_minor', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('direction', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('transaction_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('user_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ledger_entries_account_check_ecfcd4f0',
            sql`"account" IN ('GATEWAY_CASH', 'WALLET', 'HELD', 'WITHDRAWAL_PENDING')`,
          ),
          checkExpression('ledger_entries_amount_positive_6a9648c5', sql`amount_minor > 0`),
          checkExpression(
            'ledger_entries_direction_check_e2bfd96c',
            sql`"direction" IN ('DEBIT', 'CREDIT')`,
          ),
          checkExpression(
            'ledger_entries_wallet_user_5d55da85',
            sql`(account = 'WALLET' AND user_id IS NOT NULL) OR (account <> 'WALLET' AND user_id IS NULL)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ledger_transactions',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('order_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('topup_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('withdrawal_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ledger_transactions_one_source_c1964541',
            sql`(type = 'TOPUP' AND topup_id IS NOT NULL AND order_id IS NULL AND withdrawal_id IS NULL) OR (type IN ('HOLD', 'RELEASE', 'REFUND') AND order_id IS NOT NULL AND topup_id IS NULL AND withdrawal_id IS NULL) OR (type IN ('WITHDRAWAL_REQUEST', 'WITHDRAWAL_PAID', 'WITHDRAWAL_REJECTED') AND withdrawal_id IS NOT NULL AND topup_id IS NULL AND order_id IS NULL)`,
          ),
          checkExpression(
            'ledger_transactions_type_check_c3ea8cbd',
            sql`"type" IN ('TOPUP', 'HOLD', 'RELEASE', 'REFUND', 'WITHDRAWAL_REQUEST', 'WITHDRAWAL_PAID', 'WITHDRAWAL_REJECTED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'messages',
        columns: [
          col('body', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('conversation_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('sender_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('messages_body_present_cefcd8bc', sql`char_length(btrim(body)) > 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'oauth_accounts',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('provider', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('provider_user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'oauth_accounts_provider_present_00d8d906',
            sql`char_length(btrim(provider)) > 0`,
          ),
          checkExpression(
            'oauth_accounts_provider_user_present_d4e361dc',
            sql`char_length(btrim(provider_user_id)) > 0`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'order_events',
        columns: [
          col('actor_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('from_status', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('order_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('to_status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'order_events_from_status_check_c3dcdae8',
            sql`"from_status" IN ('FUNDED', 'PURCHASED', 'IN_TRANSIT', 'DISPUTED', 'COMPLETED', 'REFUNDED')`,
          ),
          checkExpression(
            'order_events_to_status_check_84157b52',
            sql`"to_status" IN ('FUNDED', 'PURCHASED', 'IN_TRANSIT', 'DISPUTED', 'COMPLETED', 'REFUNDED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'orders',
        columns: [
          col('code_attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deal_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('delivery_code_encrypted', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('receipt_url', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'orders_code_attempts_range_4fccc158',
            sql`code_attempts >= 0 AND code_attempts <= 5`,
          ),
          checkExpression(
            'orders_delivery_code_present_d5450b38',
            sql`char_length(btrim(delivery_code_encrypted)) > 0`,
          ),
          checkExpression(
            'orders_status_check_5f452c6b',
            sql`"status" IN ('FUNDED', 'PURCHASED', 'IN_TRANSIT', 'DISPUTED', 'COMPLETED', 'REFUNDED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'refresh_tokens',
        columns: [
          col('expires_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('revoked_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('token_hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'refresh_tokens_hash_present_57f2de65',
            sql`char_length(btrim(token_hash)) > 0`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'requests',
        columns: [
          col('closed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('country_code', 'character(2)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 2 } },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('customer_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('deadline', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('product_url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('requests_product_url_http_2e17514e', sql`product_url ~ '^https?://'`),
          checkExpression('requests_title_present_f5c1dd0d', sql`char_length(btrim(title)) > 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'reviews',
        columns: [
          col('author_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('comment', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('order_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('rating', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('reviews_rating_range_a517f074', sql`rating >= 1 AND rating <= 5`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'topups',
        columns: [
          col('amount_minor', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('merchant_reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('provider_txn_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('topups_amount_positive_6a9648c5', sql`amount_minor > 0`),
          checkExpression(
            'topups_merchant_reference_present_34f63e3e',
            sql`char_length(btrim(merchant_reference)) > 0`,
          ),
          checkExpression(
            'topups_status_check_2fdc6253',
            sql`"status" IN ('PENDING', 'PAID', 'FAILED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'users',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('is_admin', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('password_hash', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('preferred_locale', 'text', {
            notNull: true,
            default: lit('en'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('users_email_present_87b892f6', sql`char_length(btrim(email)) > 0`),
          checkExpression('users_name_present_8a6fe0cc', sql`char_length(btrim(name)) > 0`),
          checkExpression(
            'users_preferred_locale_check_24256772',
            sql`"preferred_locale" IN ('en', 'ar')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'verification_file_views',
        columns: [
          col('admin_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('file_type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('verification_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('viewed_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'verification_file_views_file_type_check_d34c991b',
            sql`"file_type" IN ('id_front', 'id_back', 'selfie')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'webhook_events',
        columns: [
          col('event_key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('payload', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('processed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('received_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'webhook_events_key_present_773b34e2',
            sql`char_length(btrim(event_key)) > 0`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'withdrawals',
        columns: [
          col('amount_minor', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('destination', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('method', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('processed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('processed_by', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('withdrawals_amount_positive_6a9648c5', sql`amount_minor > 0`),
          checkExpression(
            'withdrawals_destination_present_3de39eed',
            sql`char_length(btrim(destination)) > 0`,
          ),
          checkExpression(
            'withdrawals_method_check_5ddf495f',
            sql`"method" IN ('INSTAPAY', 'MOBILE_WALLET', 'BANK')`,
          ),
          checkExpression(
            'withdrawals_processing_matches_status_63ea186f',
            sql`(status = 'PENDING' AND processed_at IS NULL AND processed_by IS NULL) OR (status IN ('PAID', 'REJECTED') AND processed_at IS NOT NULL AND processed_by IS NOT NULL)`,
          ),
          checkExpression(
            'withdrawals_status_check_695ea6b1',
            sql`"status" IN ('PENDING', 'PAID', 'REJECTED')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'conversations',
        constraint: 'conversations_request_id_traveller_id_key',
        columns: ['request_id', 'traveller_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'countries',
        constraint: 'countries_name_ar_key',
        columns: ['name_ar'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'countries',
        constraint: 'countries_name_en_key',
        columns: ['name_en'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ledger_transactions',
        constraint: 'ledger_transactions_type_order_id_key',
        columns: ['type', 'order_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ledger_transactions',
        constraint: 'ledger_transactions_type_topup_id_key',
        columns: ['type', 'topup_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ledger_transactions',
        constraint: 'ledger_transactions_type_withdrawal_id_key',
        columns: ['type', 'withdrawal_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'oauth_accounts',
        constraint: 'oauth_accounts_provider_provider_user_id_key',
        columns: ['provider', 'provider_user_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'oauth_accounts',
        constraint: 'oauth_accounts_user_id_provider_key',
        columns: ['user_id', 'provider'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'orders',
        constraint: 'orders_deal_id_key',
        columns: ['deal_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'refresh_tokens',
        constraint: 'refresh_tokens_token_hash_key',
        columns: ['token_hash'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'reviews',
        constraint: 'reviews_order_id_author_id_key',
        columns: ['order_id', 'author_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'topups',
        constraint: 'topups_merchant_reference_key',
        columns: ['merchant_reference'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'topups',
        constraint: 'topups_provider_txn_id_key',
        columns: ['provider_txn_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_email_key',
        columns: ['email'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'webhook_events',
        constraint: 'webhook_events_event_key_key',
        columns: ['event_key'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'conversations',
        index: 'conversations_request_id_idx_0aa129e0',
        columns: ['request_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'conversations',
        index: 'conversations_traveller_id_idx_05afeb71',
        columns: ['traveller_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'deals',
        index: 'deals_conversation_id_idx_0c3639df',
        columns: ['conversation_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'deals',
        index: 'deals_one_pending_bffe9a4f',
        columns: ['conversation_id'],
        extras: { where: sql`(status = 'PENDING')`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_one_open_11f74245',
        columns: ['order_id'],
        extras: { where: sql`(resolved_at IS NULL)`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_opened_by_idx_56c1c0d1',
        columns: ['opened_by'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_order_id_idx_39ad19ad',
        columns: ['order_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_resolved_by_idx_fb67ae60',
        columns: ['resolved_by'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'id_verifications',
        index: 'id_verifications_one_active_430b3dea',
        columns: ['user_id'],
        extras: { where: sql`(status IN ('PENDING', 'APPROVED'))`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'id_verifications',
        index: 'id_verifications_reviewed_by_idx_ef840284',
        columns: ['reviewed_by'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'id_verifications',
        index: 'id_verifications_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ledger_entries',
        index: 'ledger_entries_transaction_id_idx_d55c89e2',
        columns: ['transaction_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ledger_entries',
        index: 'ledger_entries_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ledger_transactions',
        index: 'ledger_transactions_order_id_idx_39ad19ad',
        columns: ['order_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ledger_transactions',
        index: 'ledger_transactions_topup_id_idx_5895b671',
        columns: ['topup_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ledger_transactions',
        index: 'ledger_transactions_withdrawal_id_idx_37536b06',
        columns: ['withdrawal_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'messages',
        index: 'messages_conversation_id_idx_0c3639df',
        columns: ['conversation_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'messages',
        index: 'messages_sender_id_idx_311853a4',
        columns: ['sender_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'oauth_accounts',
        index: 'oauth_accounts_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'order_events',
        index: 'order_events_actor_id_idx_69a2164d',
        columns: ['actor_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'order_events',
        index: 'order_events_order_id_idx_39ad19ad',
        columns: ['order_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'refresh_tokens',
        index: 'refresh_tokens_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'requests',
        index: 'requests_country_code_idx_983f1079',
        columns: ['country_code'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'requests',
        index: 'requests_customer_id_idx_e16dfa6b',
        columns: ['customer_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'reviews',
        index: 'reviews_author_id_idx_f3862461',
        columns: ['author_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'reviews',
        index: 'reviews_order_id_idx_39ad19ad',
        columns: ['order_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'topups',
        index: 'topups_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'verification_file_views',
        index: 'verification_file_views_admin_id_idx_78cc3551',
        columns: ['admin_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'verification_file_views',
        index: 'verification_file_views_verification_id_idx_4f68967e',
        columns: ['verification_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'withdrawals',
        index: 'withdrawals_processed_by_idx_a4103519',
        columns: ['processed_by'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'withdrawals',
        index: 'withdrawals_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'conversations',
        foreignKey: {
          name: 'conversations_request_id_fkey',
          columns: ['request_id'],
          references: { schema: 'public', table: 'requests', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'conversations',
        foreignKey: {
          name: 'conversations_traveller_id_fkey',
          columns: ['traveller_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'deals',
        foreignKey: {
          name: 'deals_conversation_id_fkey',
          columns: ['conversation_id'],
          references: { schema: 'public', table: 'conversations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'disputes',
        foreignKey: {
          name: 'disputes_opened_by_fkey',
          columns: ['opened_by'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'disputes',
        foreignKey: {
          name: 'disputes_order_id_fkey',
          columns: ['order_id'],
          references: { schema: 'public', table: 'orders', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'disputes',
        foreignKey: {
          name: 'disputes_resolved_by_fkey',
          columns: ['resolved_by'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'id_verifications',
        foreignKey: {
          name: 'id_verifications_reviewed_by_fkey',
          columns: ['reviewed_by'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'id_verifications',
        foreignKey: {
          name: 'id_verifications_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ledger_entries',
        foreignKey: {
          name: 'ledger_entries_transaction_id_fkey',
          columns: ['transaction_id'],
          references: { schema: 'public', table: 'ledger_transactions', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ledger_entries',
        foreignKey: {
          name: 'ledger_entries_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ledger_transactions',
        foreignKey: {
          name: 'ledger_transactions_order_id_fkey',
          columns: ['order_id'],
          references: { schema: 'public', table: 'orders', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ledger_transactions',
        foreignKey: {
          name: 'ledger_transactions_topup_id_fkey',
          columns: ['topup_id'],
          references: { schema: 'public', table: 'topups', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ledger_transactions',
        foreignKey: {
          name: 'ledger_transactions_withdrawal_id_fkey',
          columns: ['withdrawal_id'],
          references: { schema: 'public', table: 'withdrawals', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'messages',
        foreignKey: {
          name: 'messages_conversation_id_fkey',
          columns: ['conversation_id'],
          references: { schema: 'public', table: 'conversations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'messages',
        foreignKey: {
          name: 'messages_sender_id_fkey',
          columns: ['sender_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'oauth_accounts',
        foreignKey: {
          name: 'oauth_accounts_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'order_events',
        foreignKey: {
          name: 'order_events_actor_id_fkey',
          columns: ['actor_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'order_events',
        foreignKey: {
          name: 'order_events_order_id_fkey',
          columns: ['order_id'],
          references: { schema: 'public', table: 'orders', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'orders',
        foreignKey: {
          name: 'orders_deal_id_fkey',
          columns: ['deal_id'],
          references: { schema: 'public', table: 'deals', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'refresh_tokens',
        foreignKey: {
          name: 'refresh_tokens_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'requests',
        foreignKey: {
          name: 'requests_country_code_fkey',
          columns: ['country_code'],
          references: { schema: 'public', table: 'countries', columns: ['code'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'requests',
        foreignKey: {
          name: 'requests_customer_id_fkey',
          columns: ['customer_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'reviews',
        foreignKey: {
          name: 'reviews_author_id_fkey',
          columns: ['author_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'reviews',
        foreignKey: {
          name: 'reviews_order_id_fkey',
          columns: ['order_id'],
          references: { schema: 'public', table: 'orders', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'topups',
        foreignKey: {
          name: 'topups_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'verification_file_views',
        foreignKey: {
          name: 'verification_file_views_admin_id_fkey',
          columns: ['admin_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'verification_file_views',
        foreignKey: {
          name: 'verification_file_views_verification_id_fkey',
          columns: ['verification_id'],
          references: { schema: 'public', table: 'id_verifications', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'withdrawals',
        foreignKey: {
          name: 'withdrawals_processed_by_fkey',
          columns: ['processed_by'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'withdrawals',
        foreignKey: {
          name: 'withdrawals_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
