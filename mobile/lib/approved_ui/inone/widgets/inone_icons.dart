import 'package:flutter/material.dart';

/// Единая точка подстановки иконок. Сейчас — Material Icons;
/// кастомный набор иконок подключается заменой значений здесь.
abstract final class InOneIcons {
  // Навигация
  static const IconData back = Icons.chevron_left_rounded;
  static const IconData chevronRight = Icons.chevron_right_rounded;
  static const IconData menu = Icons.menu_rounded;
  static const IconData more = Icons.more_vert_rounded;
  static const IconData plus = Icons.add_rounded;

  // Нижняя навигация: Лента, Звонки, +, Сообщения, Профиль
  static const IconData feed = Icons.dynamic_feed_outlined;
  static const IconData calls = Icons.call_outlined;
  static const IconData messages = Icons.chat_bubble_outline_rounded;
  static const IconData profile = Icons.person_outline_rounded;

  // Общие
  static const IconData search = Icons.search_rounded;
  static const IconData filter = Icons.sort_rounded;
  static const IconData edit = Icons.edit_outlined;
  static const IconData verified = Icons.verified_rounded;
  static const IconData bell = Icons.notifications_none_rounded;
  static const IconData mail = Icons.mail_outline_rounded;
  static const IconData call = Icons.call_outlined;
  static const IconData group = Icons.group_outlined;
  static const IconData camera = Icons.photo_camera_outlined;
  static const IconData attach = Icons.attach_file_rounded;
  static const IconData send = Icons.arrow_upward_rounded;
  static const IconData emoji = Icons.sentiment_satisfied_alt_outlined;
  static const IconData apple = Icons.apple;

  // Модули / элементы списков
  static const IconData tasks = Icons.check_circle_outline_rounded;
  static const IconData projects = Icons.folder_outlined;
  static const IconData files = Icons.description_outlined;
  static const IconData workspace = Icons.grid_view_rounded;
  static const IconData privacy = Icons.shield_outlined;
  static const IconData help = Icons.help_outline_rounded;
  static const IconData settings = Icons.settings_outlined;
  static const IconData logout = Icons.logout_rounded;
  static const IconData crm = Icons.favorite_border_rounded;
  static const IconData kanban = Icons.view_kanban_outlined;
  static const IconData calendar = Icons.calendar_today_outlined;
  static const IconData lead = Icons.person_add_alt_1_outlined;
  static const IconData order = Icons.receipt_long_outlined;
  static const IconData campaign = Icons.campaign_outlined;
  static const IconData deadline = Icons.event_available_outlined;
  static const IconData note = Icons.sticky_note_2_outlined;
  static const IconData quote = Icons.request_quote_outlined;
  static const IconData error = Icons.error_outline_rounded;
  static const IconData warning = Icons.warning_amber_rounded;
  static const IconData wifiOff = Icons.wifi_off_rounded;
  static const IconData chat = Icons.chat_bubble_outline_rounded;
  static const IconData searchOff = Icons.search_off_rounded;
  static const IconData inbox = Icons.inbox_outlined;
  static const IconData check = Icons.check_rounded;
  static const IconData done = Icons.done_all_rounded;
  static const IconData chevronDown = Icons.keyboard_arrow_down_rounded;
  static const IconData darkMode = Icons.dark_mode_outlined;
  static const IconData lightMode = Icons.light_mode_outlined;
  static const IconData download = Icons.file_download_outlined;
  static const IconData video = Icons.videocam_outlined;
  static const IconData pin = Icons.place_outlined;
  static const IconData repeat = Icons.repeat_rounded;
  static const IconData close = Icons.close_rounded;
  static const IconData heart = Icons.favorite_border_rounded;
  static const IconData heartFilled = Icons.favorite_rounded;
  static const IconData bookmark = Icons.bookmark_border_rounded;
  static const IconData bookmarkFilled = Icons.bookmark_rounded;
  static const IconData share = Icons.share_outlined;
  static const IconData poll = Icons.poll_outlined;
  static const IconData mic = Icons.mic_none_rounded;
  static const IconData micOff = Icons.mic_off_rounded;
  static const IconData speaker = Icons.volume_up_outlined;
  static const IconData endCall = Icons.call_end_rounded;
  static const IconData callIncoming = Icons.call_received_rounded;
  static const IconData callOutgoing = Icons.call_made_rounded;
  static const IconData callMissed = Icons.call_missed_rounded;
  static const IconData userAdd = Icons.person_add_alt_1_outlined;
  static const IconData folder = Icons.folder_outlined;
  static const IconData fileDoc = Icons.insert_drive_file_outlined;
  static const IconData image = Icons.image_outlined;
  static const IconData upload = Icons.file_upload_outlined;
  static const IconData trash = Icons.delete_outline_rounded;
  static const IconData link = Icons.link_rounded;
  static const IconData copy = Icons.content_copy_outlined;
  static const IconData lock = Icons.lock_outline_rounded;
  static const IconData sparkle = Icons.auto_awesome_outlined;
  static const IconData history = Icons.history_rounded;
  static const IconData globe = Icons.language_rounded;
  static const IconData device = Icons.smartphone_outlined;
  static const IconData laptop = Icons.laptop_mac_rounded;
  static const IconData key = Icons.key_rounded;
  static const IconData eye = Icons.visibility_outlined;
  static const IconData ban = Icons.block_rounded;
  static const IconData storage = Icons.storage_rounded;
  static const IconData gridView = Icons.grid_view_rounded;
  static const IconData board = Icons.view_week_outlined;
  static const IconData building = Icons.apartment_outlined;
  static const IconData journal = Icons.menu_book_outlined;
  static const IconData stage = Icons.linear_scale_rounded;
  static const IconData qrCode = Icons.qr_code_2;
  static const IconData nfc = Icons.nfc_rounded;
  static const IconData bluetooth = Icons.bluetooth_rounded;
}
