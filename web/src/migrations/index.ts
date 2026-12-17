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
import * as migration_20261205_120000_courriers from './20261205_120000_courriers';
import * as migration_20261205_130000_workshop_cover from './20261205_130000_workshop_cover';
import * as migration_20261205_140000_workshop_cover_frame from './20261205_140000_workshop_cover_frame';
import * as migration_20261205_150000_listing_and_home from './20261205_150000_listing_and_home';
import * as migration_20261205_160000_seat_messages from './20261205_160000_seat_messages';
import * as migration_20261205_170000_cover_zoom from './20261205_170000_cover_zoom';
import * as migration_20261205_180000_card_tones from './20261205_180000_card_tones';
import * as migration_20261205_190000_privatisation_page from './20261205_190000_privatisation_page';
import * as migration_20261205_200000_appearances from './20261205_200000_appearances';
import * as migration_20261210_220000_payment_settings from './20261210_220000_payment_settings';
import * as migration_20261211_001000_workshop_pages from './20261211_001000_workshop_pages';
import * as migration_20261211_120000_cours_sessions from './20261211_120000_cours_sessions';
import * as migration_20261211_140000_social_links from './20261211_140000_social_links';
import * as migration_20261211_150000_photo_frames from './20261211_150000_photo_frames';
import * as migration_20261211_171500_reservation_gift from './20261211_171500_reservation_gift';
import * as migration_20261211_184500_reservation_staff_note from './20261211_184500_reservation_staff_note';
import * as migration_20261211_210000_cours_aside_photo from './20261211_210000_cours_aside_photo';
import * as migration_20261212_090000_workshop_price_unit from './20261212_090000_workshop_price_unit';
import * as migration_20261215_160000_gift_cards from './20261215_160000_gift_cards';
import * as migration_20261215_161000_gift_shop_highlight from './20261215_161000_gift_shop_highlight';
import * as migration_20261215_162000_reservation_gift_card from './20261215_162000_reservation_gift_card';
import * as migration_20261215_170000_reservation_payment_guard from './20261215_170000_reservation_payment_guard';
import * as migration_20261215_160000_arrival_notice from './20261215_160000_arrival_notice';
import * as migration_20261216_110000_partial_payment_status from './20261216_110000_partial_payment_status';
import * as migration_20261216_120000_gift_purchase from './20261216_120000_gift_purchase';
import * as migration_20261216_130000_gift_validity_default from './20261216_130000_gift_validity_default';
import * as migration_20261217_090000_gift_validity_six_months from './20261217_090000_gift_validity_six_months';
import * as migration_20261217_100000_child_first_names from './20261217_100000_child_first_names';
import * as migration_20261217_110000_workshop_email_notice from './20261217_110000_workshop_email_notice';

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
    up: migration_20261205_120000_courriers.up,
    down: migration_20261205_120000_courriers.down,
    name: '20261205_120000_courriers',
  },
  {
    up: migration_20261205_130000_workshop_cover.up,
    down: migration_20261205_130000_workshop_cover.down,
    name: '20261205_130000_workshop_cover',
  },
  {
    up: migration_20261205_140000_workshop_cover_frame.up,
    down: migration_20261205_140000_workshop_cover_frame.down,
    name: '20261205_140000_workshop_cover_frame',
  },
  {
    up: migration_20261205_150000_listing_and_home.up,
    down: migration_20261205_150000_listing_and_home.down,
    name: '20261205_150000_listing_and_home',
  },
  {
    up: migration_20261205_160000_seat_messages.up,
    down: migration_20261205_160000_seat_messages.down,
    name: '20261205_160000_seat_messages',
  },
  {
    up: migration_20261205_170000_cover_zoom.up,
    down: migration_20261205_170000_cover_zoom.down,
    name: '20261205_170000_cover_zoom',
  },
  {
    up: migration_20261205_180000_card_tones.up,
    down: migration_20261205_180000_card_tones.down,
    name: '20261205_180000_card_tones',
  },
  {
    up: migration_20261205_190000_privatisation_page.up,
    down: migration_20261205_190000_privatisation_page.down,
    name: '20261205_190000_privatisation_page',
  },
  {
    up: migration_20261205_200000_appearances.up,
    down: migration_20261205_200000_appearances.down,
    name: '20261205_200000_appearances',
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
  {
    up: migration_20261211_120000_cours_sessions.up,
    down: migration_20261211_120000_cours_sessions.down,
    name: '20261211_120000_cours_sessions',
  },
  {
    up: migration_20261211_140000_social_links.up,
    down: migration_20261211_140000_social_links.down,
    name: '20261211_140000_social_links',
  },
  {
    up: migration_20261211_150000_photo_frames.up,
    down: migration_20261211_150000_photo_frames.down,
    name: '20261211_150000_photo_frames',
  },
  {
    up: migration_20261211_171500_reservation_gift.up,
    down: migration_20261211_171500_reservation_gift.down,
    name: '20261211_171500_reservation_gift',
  },
  {
    up: migration_20261211_184500_reservation_staff_note.up,
    down: migration_20261211_184500_reservation_staff_note.down,
    name: '20261211_184500_reservation_staff_note',
  },
  {
    up: migration_20261211_210000_cours_aside_photo.up,
    down: migration_20261211_210000_cours_aside_photo.down,
    name: '20261211_210000_cours_aside_photo',
  },
  {
    up: migration_20261212_090000_workshop_price_unit.up,
    down: migration_20261212_090000_workshop_price_unit.down,
    name: '20261212_090000_workshop_price_unit',
  },
  {
    up: migration_20261215_160000_gift_cards.up,
    down: migration_20261215_160000_gift_cards.down,
    name: '20261215_160000_gift_cards',
  },
  {
    up: migration_20261215_161000_gift_shop_highlight.up,
    down: migration_20261215_161000_gift_shop_highlight.down,
    name: '20261215_161000_gift_shop_highlight',
  },
  {
    up: migration_20261215_162000_reservation_gift_card.up,
    down: migration_20261215_162000_reservation_gift_card.down,
    name: '20261215_162000_reservation_gift_card',
  },
  {
    up: migration_20261215_170000_reservation_payment_guard.up,
    down: migration_20261215_170000_reservation_payment_guard.down,
    name: '20261215_170000_reservation_payment_guard',
  },
  {
    up: migration_20261215_160000_arrival_notice.up,
    down: migration_20261215_160000_arrival_notice.down,
    name: '20261215_160000_arrival_notice',
  },
  {
    up: migration_20261216_110000_partial_payment_status.up,
    down: migration_20261216_110000_partial_payment_status.down,
    name: '20261216_110000_partial_payment_status',
  },
  {
    up: migration_20261216_120000_gift_purchase.up,
    down: migration_20261216_120000_gift_purchase.down,
    name: '20261216_120000_gift_purchase',
  },
  {
    up: migration_20261216_130000_gift_validity_default.up,
    down: migration_20261216_130000_gift_validity_default.down,
    name: '20261216_130000_gift_validity_default',
  },
  {
    up: migration_20261217_090000_gift_validity_six_months.up,
    down: migration_20261217_090000_gift_validity_six_months.down,
    name: '20261217_090000_gift_validity_six_months',
  },
  {
    up: migration_20261217_100000_child_first_names.up,
    down: migration_20261217_100000_child_first_names.down,
    name: '20261217_100000_child_first_names',
  },
  {
    up: migration_20261217_110000_workshop_email_notice.up,
    down: migration_20261217_110000_workshop_email_notice.down,
    name: '20261217_110000_workshop_email_notice',
  },
];
