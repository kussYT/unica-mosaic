import * as migration_20261106_102400_initial from './20261106_102400_initial';
import * as migration_20261106_102417_ateliers_sessions from './20261106_102417_ateliers_sessions';
import * as migration_20261108_160000_reservations from './20261108_160000_reservations';
import * as migration_20261108_161000_reservation_session_sync from './20261108_161000_reservation_session_sync';
import * as migration_20261108_161100_reservation_hold_expiry from './20261108_161100_reservation_hold_expiry';
import * as migration_20261108_220000_stripe_booking from './20261108_220000_stripe_booking';
import * as migration_20261119_132320_realisations from './20261119_132320_realisations';
import * as migration_20261119_135755_mosaic_kids_products from './20261119_135755_mosaic_kids_products';
import * as migration_20261130_101710_editorial_pages from './20261130_101710_editorial_pages';
import * as migration_20261201_170753_staff_username from './20261201_170753_staff_username';
import * as migration_20261204_090000_kit_orders from './20261204_090000_kit_orders';
import * as migration_20261204_103000_kit_stock_holds from './20261204_103000_kit_stock_holds';
import * as migration_20261204_120000_reservation_email_flags from './20261204_120000_reservation_email_flags';
import * as migration_20261210_220000_payment_settings from './20261210_220000_payment_settings';
import * as migration_20261211_001000_workshop_pages from './20261211_001000_workshop_pages';

export const migrations = [
  {
    up: migration_20261106_102400_initial.up,
    down: migration_20261106_102400_initial.down,
    name: '20261106_102400_initial',
  },
  {
    up: migration_20261106_102417_ateliers_sessions.up,
    down: migration_20261106_102417_ateliers_sessions.down,
    name: '20261106_102417_ateliers_sessions',
  },
  {
    up: migration_20261108_160000_reservations.up,
    down: migration_20261108_160000_reservations.down,
    name: '20261108_160000_reservations',
  },
  {
    up: migration_20261108_161000_reservation_session_sync.up,
    down: migration_20261108_161000_reservation_session_sync.down,
    name: '20261108_161000_reservation_session_sync',
  },
  {
    up: migration_20261108_161100_reservation_hold_expiry.up,
    down: migration_20261108_161100_reservation_hold_expiry.down,
    name: '20261108_161100_reservation_hold_expiry',
  },
  {
    up: migration_20261108_220000_stripe_booking.up,
    down: migration_20261108_220000_stripe_booking.down,
    name: '20261108_220000_stripe_booking',
  },
  {
    up: migration_20261119_132320_realisations.up,
    down: migration_20261119_132320_realisations.down,
    name: '20261119_132320_realisations',
  },
  {
    up: migration_20261119_135755_mosaic_kids_products.up,
    down: migration_20261119_135755_mosaic_kids_products.down,
    name: '20261119_135755_mosaic_kids_products',
  },
  {
    up: migration_20261130_101710_editorial_pages.up,
    down: migration_20261130_101710_editorial_pages.down,
    name: '20261130_101710_editorial_pages',
  },
  {
    up: migration_20261201_170753_staff_username.up,
    down: migration_20261201_170753_staff_username.down,
    name: '20261201_170753_staff_username'
  },
  {
    up: migration_20261204_090000_kit_orders.up,
    down: migration_20261204_090000_kit_orders.down,
    name: '20261204_090000_kit_orders',
  },
  {
    up: migration_20261204_103000_kit_stock_holds.up,
    down: migration_20261204_103000_kit_stock_holds.down,
    name: '20261204_103000_kit_stock_holds',
  },
  {
    up: migration_20261204_120000_reservation_email_flags.up,
    down: migration_20261204_120000_reservation_email_flags.down,
    name: '20261204_120000_reservation_email_flags',
  },
  {
    up: migration_20261210_220000_payment_settings.up,
    down: migration_20261210_220000_payment_settings.down,
    name: '20261210_220000_payment_settings',
  },
  {
    up: migration_20261211_001000_workshop_pages.up,
    down: migration_20261211_001000_workshop_pages.down,
    name: '20261211_001000_workshop_pages',
  },
];
