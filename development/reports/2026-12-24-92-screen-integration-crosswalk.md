# Approved 92-screen integration crosswalk — 2026-12-24

- Target main SHA: `5d5627db7e7cd7f827a2d4344ddbb0e486779ff4`
- Source registry: `mobile/lib/approved_ui/approved_screen_registry.json`
- Interaction registry: `mobile/interaction_coverage/screen-registry.json` (base SHA `8be933b0a364a97f5a56df1040187a97fd1b4c42`, status `IN_PROGRESS`)
- Active host: `mobile/lib/app/inone_mobile_app.dart`
- API contract: `mobile/API-CONTRACTS-BETA-1.md`
- Backend: `inone-development-archive-0.6.0/engine/src/server.js`

## Evidence summary

| Check | Result |
|---|---:|
| Approved public screen classes | 92 |
| Approved screen destination files present in main tree | 92/92 |
| Interaction registry screen records | 41 |
| Approved screens matched to interaction registry by source basename | 34/92 |
| Registered action definitions | 181 |
| Approved classes directly referenced by active app host source | 23/92 |
| Approved screens with API contract ID via interaction registry | 27/92 |
| Approved screens with no interaction-registry mapping | 58 |
| Approved screens with no API contract ID | 65 |

**Interpretation:** this is a static source crosswalk, not a runtime reachability test. A direct class reference in the host is evidence of a host reference, not proof that a user can navigate to it. Conversely, absence of a direct class reference does not prove it is unreachable through a parent widget or adapter. Backend route evidence is a literal-string comparison only; dynamic regex routes require a separate handler-level trace. The interaction registry itself is stale relative to main and is incomplete against the 92-screen approved catalogue.

## Crosswalk

| # | Approved screen class | Destination source | File exists | Interaction ID | Scope | Host source ref | Actions | API ID | Contract row | Backend route token |
|---:|---|---|---|---|---|---|---:|---|---|---|
| 01 | InOneRequestsAdminScreen | `mobile/lib/approved_ui/inone/screens/admin/ps01_requests_admin_screen.dart` | YES | PS-01 | beta1 | DIRECT REF | 3 | PS-01 | CONTRACT ROW | no endpoint mapped |
| 02 | InOneRequestAdminDetailsScreen | `mobile/lib/approved_ui/inone/screens/admin/ps02_request_admin_details_screen.dart` | YES | PS-02 | beta1 | DIRECT REF | 4 | PS-02 | CONTRACT ROW | no endpoint mapped |
| 03 | InOneRequestDecisionScreen | `mobile/lib/approved_ui/inone/screens/admin/ps03_request_decision_screen.dart` | YES | PS-03 | beta1 | DIRECT REF | 4 | PS-03 | CONTRACT ROW | no endpoint mapped |
| 04 | InOneLoginScreen | `mobile/lib/approved_ui/inone/screens/auth/sc01_login_screen.dart` | YES | SC-01 | beta1 | DIRECT REF | 6 | SC-01 | CONTRACT ROW | no endpoint mapped |
| 05 | InOneRegisterEmailScreen | `mobile/lib/approved_ui/inone/screens/auth/sc02_register_email_screen.dart` | YES | SC-02 | beta1 | DIRECT REF | 4 | SC-02 | CONTRACT ROW | no endpoint mapped |
| 06 | InOneEmailCodeScreen | `mobile/lib/approved_ui/inone/screens/auth/sc03_email_code_screen.dart` | YES | SC-03 | beta1 | DIRECT REF | 4 | SC-03 | CONTRACT ROW | no endpoint mapped |
| 07 | InOneCreateAccountScreen | `mobile/lib/approved_ui/inone/screens/auth/sc04_create_account_screen.dart` | YES | SC-04 | beta1 | DIRECT REF | 3 | SC-04 | CONTRACT ROW | no endpoint mapped |
| 08 | InOneProviderNicknameScreen | `mobile/lib/approved_ui/inone/screens/auth/sc06_provider_nickname_screen.dart` | YES | SC-06 | beta1 | NO DIRECT REF | 3 | SC-06 | CONTRACT ROW | no endpoint mapped |
| 09 | InOneRecoveryStartScreen | `mobile/lib/approved_ui/inone/screens/auth/sc07_recovery_start_screen.dart` | YES | SC-07 | beta1 | DIRECT REF | 4 | SC-07 | CONTRACT ROW | no endpoint mapped |
| 10 | InOneRecoveryConfirmScreen | `mobile/lib/approved_ui/inone/screens/auth/sc08_recovery_confirm_screen.dart` | YES | SC-08 | beta1 | NO DIRECT REF | 1 | SC-08 | CONTRACT ROW | no endpoint mapped |
| 11 | InOneNewPasswordScreen | `mobile/lib/approved_ui/inone/screens/auth/sc09_new_password_screen.dart` | YES | SC-09 | beta1 | DIRECT REF | 2 | SC-09 | CONTRACT ROW | no endpoint mapped |
| 12 | InOneNotYouScreen | `mobile/lib/approved_ui/inone/screens/auth/sc10_not_you_screen.dart` | YES | SC-10 | beta1 | DIRECT REF | 3 | SC-10 | CONTRACT ROW | no endpoint mapped |
| 13 | InOneLoginWaitingScreen | `mobile/lib/approved_ui/inone/screens/auth/sc11_login_waiting_screen.dart` | YES | SC-11 | beta1 | DIRECT REF | 2 | SC-11 | CONTRACT ROW | no endpoint mapped |
| 14 | InOneLogoutScreen | `mobile/lib/approved_ui/inone/screens/auth/sc12_logout_screen.dart` | YES | SC-12 | beta1 | DIRECT REF | 2 | SC-12 | CONTRACT ROW | no endpoint mapped |
| 15 | InOneAvailabilityScreen | `mobile/lib/approved_ui/inone/screens/calendar/inone_availability_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 16 | InOneCalendarDayScreen | `mobile/lib/approved_ui/inone/screens/calendar/inone_calendar_day_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 17 | InOneCalendarMonthScreen | `mobile/lib/approved_ui/inone/screens/calendar/inone_calendar_month_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 18 | InOneCalendarWeekScreen | `mobile/lib/approved_ui/inone/screens/calendar/inone_calendar_week_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 19 | InOneEventDetailsScreen | `mobile/lib/approved_ui/inone/screens/calendar/inone_event_details_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 20 | InOneNewEventScreen | `mobile/lib/approved_ui/inone/screens/calendar/inone_new_event_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 21 | InOneActiveCallScreen | `mobile/lib/approved_ui/inone/screens/calls/inone_active_call_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 22 | InOneIncomingCallScreen | `mobile/lib/approved_ui/inone/screens/calls/inone_active_call_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 23 | InOneCallDetailsScreen | `mobile/lib/approved_ui/inone/screens/calls/inone_call_details_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 24 | InOneCallsScreen | `mobile/lib/approved_ui/inone/screens/calls/inone_calls_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 25 | InOneContactCardScreen | `mobile/lib/approved_ui/inone/screens/contact_card/inone_contact_card_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 26 | InOneContactSearchScreen | `mobile/lib/approved_ui/inone/screens/contacts/inone_contact_search_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 27 | InOneAddLeadScreen | `mobile/lib/approved_ui/inone/screens/crm/inone_add_lead_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 28 | InOneAddNoteScreen | `mobile/lib/approved_ui/inone/screens/crm/inone_add_note_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 29 | InOneLeadCardScreen | `mobile/lib/approved_ui/inone/screens/crm/inone_lead_card_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 30 | InOneMoveStageSheet | `mobile/lib/approved_ui/inone/screens/crm/inone_move_stage_sheet.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 31 | InOneFeedScreen | `mobile/lib/approved_ui/inone/screens/feed/inone_feed_screen.dart` | YES | D100 | beta1 | NO DIRECT REF | 6 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 32 | InOneNewPostScreen | `mobile/lib/approved_ui/inone/screens/feed/inone_new_post_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 33 | InOnePostAudienceScreen | `mobile/lib/approved_ui/inone/screens/feed/inone_post_audience_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 34 | InOnePostCommentsScreen | `mobile/lib/approved_ui/inone/screens/feed/inone_post_comments_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 35 | InOneProfileLookScreen | `mobile/lib/approved_ui/inone/screens/feed/inone_profile_look_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 36 | InOneFileDetailsScreen | `mobile/lib/approved_ui/inone/screens/files/inone_file_details_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 37 | InOneFileShareScreen | `mobile/lib/approved_ui/inone/screens/files/inone_file_share_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 38 | InOneFilesScreen | `mobile/lib/approved_ui/inone/screens/files/inone_files_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 39 | InOneFolderScreen | `mobile/lib/approved_ui/inone/screens/files/inone_folder_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 40 | InOneUploadScreen | `mobile/lib/approved_ui/inone/screens/files/inone_upload_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 41 | InOneGroupInfoScreen | `mobile/lib/approved_ui/inone/screens/groups/inone_group_info_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 42 | InOneGroupMembersScreen | `mobile/lib/approved_ui/inone/screens/groups/inone_group_members_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 43 | InOneGroupsScreen | `mobile/lib/approved_ui/inone/screens/groups/inone_groups_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 44 | InOneInvitationsScreen | `mobile/lib/approved_ui/inone/screens/groups/inone_invitations_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 45 | InOneNewGroupScreen | `mobile/lib/approved_ui/inone/screens/groups/inone_new_group_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 46 | InOneChatThreadScreen | `mobile/lib/approved_ui/inone/screens/main/inone_chat_thread_screen.dart` | YES | CH-02 | beta1 | DIRECT REF | 9 | CH-02 | CONTRACT ROW | no endpoint mapped |
| 47 | InOneDealDetailScreen | `mobile/lib/approved_ui/inone/screens/main/inone_deal_detail_screen.dart` | YES | B2-CRM-DEAL-DETAIL | beta2 | NO DIRECT REF | 5 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 48 | InOneDealsBoardScreen | `mobile/lib/approved_ui/inone/screens/main/inone_deals_board_screen.dart` | YES | B2-CRM-DEALS-BOARD | beta2 | NO DIRECT REF | 4 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 49 | InOneEmptyStatesScreen | `mobile/lib/approved_ui/inone/screens/main/inone_empty_states_screen.dart` | YES | SHARED-EMPTY-STATES | shared | NO DIRECT REF | 3 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 50 | InOneLeadsScreen | `mobile/lib/approved_ui/inone/screens/main/inone_leads_screen.dart` | YES | B2-CRM-LEADS | beta2 | NO DIRECT REF | 6 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 51 | InOneLoadingErrorScreen | `mobile/lib/approved_ui/inone/screens/main/inone_loading_error_screen.dart` | YES | SHARED-LOADING-ERROR | shared | DIRECT REF | 1 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 52 | InOneMessagesScreen | `mobile/lib/approved_ui/inone/screens/main/inone_messages_screen.dart` | YES | CH-01 | beta1 | DIRECT REF | 8 | CH-01 | CONTRACT ROW | no endpoint mapped |
| 53 | InOneNotificationsScreen | `mobile/lib/approved_ui/inone/screens/main/inone_notifications_screen.dart` | YES | D06 | beta1 | DIRECT REF | 7 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 54 | InOneOrgProfileScreen | `mobile/lib/approved_ui/inone/screens/main/inone_org_profile_screen.dart` | YES | OR-01 | beta1 | DIRECT REF | 10 | OR-01 | CONTRACT ROW | no endpoint mapped |
| 55 | InOneProfileScreen | `mobile/lib/approved_ui/inone/screens/main/inone_profile_screen.dart` | YES | PR-01 | beta1 | DIRECT REF | 7 | PR-01 | CONTRACT ROW | no endpoint mapped |
| 56 | InOneWorkspaceScreen | `mobile/lib/approved_ui/inone/screens/main/inone_workspace_screen.dart` | YES | SC-00 | beta1 | DIRECT REF | 6 | SC-00 | CONTRACT ROW | no endpoint mapped |
| 57 | InOneLeaveOrgScreen | `mobile/lib/approved_ui/inone/screens/organizations/inone_leave_org_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 58 | InOneMembersRolesScreen | `mobile/lib/approved_ui/inone/screens/organizations/inone_members_roles_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 59 | InOneMyOrganizationsScreen | `mobile/lib/approved_ui/inone/screens/organizations/inone_my_organizations_screen.dart` | YES | SCREEN-190 | beta1 | DIRECT REF | 3 | OR-01 | CONTRACT ROW | no endpoint mapped |
| 60 | InOneOrgJournalScreen | `mobile/lib/approved_ui/inone/screens/organizations/inone_org_journal_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 61 | InOneOrgLinksScreen | `mobile/lib/approved_ui/inone/screens/organizations/inone_org_links_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 62 | InOneOrgSettingsScreen | `mobile/lib/approved_ui/inone/screens/organizations/inone_org_settings_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 63 | InOneNewRequestScreen | `mobile/lib/approved_ui/inone/screens/organizations/rq01_new_request_screen.dart` | YES | RQ-01 | beta1 | NO DIRECT REF | 4 | RQ-01 | CONTRACT ROW | no endpoint mapped |
| 64 | InOneRequestDocumentsScreen | `mobile/lib/approved_ui/inone/screens/organizations/rq02_request_documents_screen.dart` | YES | RQ-02 | beta1 | NO DIRECT REF | 6 | RQ-02 | CONTRACT ROW | no endpoint mapped |
| 65 | InOneMyRequestsScreen | `mobile/lib/approved_ui/inone/screens/organizations/rq03_my_requests_screen.dart` | YES | RQ-03 | beta1 | NO DIRECT REF | 3 | RQ-03 | CONTRACT ROW | no endpoint mapped |
| 66 | InOneRequestDetailsScreen | `mobile/lib/approved_ui/inone/screens/organizations/rq04_request_details_screen.dart` | YES | RQ-04 | beta1 | NO DIRECT REF | 3 | RQ-04 | CONTRACT ROW | no endpoint mapped |
| 67 | InOneProfileOtherScreen | `mobile/lib/approved_ui/inone/screens/profile/inone_profile_other_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 68 | InOneProjectCardScreen | `mobile/lib/approved_ui/inone/screens/projects/inone_project_card_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 69 | InOneProjectsListScreen | `mobile/lib/approved_ui/inone/screens/projects/inone_projects_list_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 70 | InOneChangeNicknameScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_change_nickname_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 71 | InOneContactInfoScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_contact_info_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 72 | InOneDevicesScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_devices_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 73 | InOneGroupPermissionsScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_group_permissions_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 74 | InOneGroupSettingsScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_group_settings_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 75 | InOneHelpScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_help_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 76 | InOneLanguageScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_language_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 77 | InOneLinkedAccountsScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_linked_accounts_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 78 | InOneNotificationSettingsScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_notification_settings_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 79 | InOnePrivacyScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_privacy_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 80 | InOneProfileSettingsScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_profile_settings_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 81 | InOneSecurityScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_security_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 82 | InOneSettingsScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_settings_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 83 | InOneStorageScreen | `mobile/lib/approved_ui/inone/screens/settings/inone_storage_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 84 | InOneNotificationsSettingsScreen | `mobile/lib/approved_ui/inone/screens/settings/st01_notifications_settings_screen.dart` | YES | ST-01 | beta1 | DIRECT REF | 2 | ST-01 | CONTRACT ROW | no endpoint mapped |
| 85 | InOneSystemStatusScreen | `mobile/lib/approved_ui/inone/screens/settings/st02_system_status_screen.dart` | YES | ST-02 | beta1 | DIRECT REF | 1 | ST-02 | CONTRACT ROW | no endpoint mapped |
| 86 | InOneBannersStatesScreen | `mobile/lib/approved_ui/inone/screens/settings/st03_banners_states_screen.dart` | YES | ST-03 | beta1 | DIRECT REF | 1 | ST-03 | CONTRACT ROW | no endpoint mapped |
| 87 | InOneSindyAccessScreen | `mobile/lib/approved_ui/inone/screens/sindy/inone_sindy_access_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 88 | InOneSindyHistoryScreen | `mobile/lib/approved_ui/inone/screens/sindy/inone_sindy_history_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 89 | InOneKanbanBoardScreen | `mobile/lib/approved_ui/inone/screens/tasks/inone_kanban_board_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 90 | InOneNewTaskScreen | `mobile/lib/approved_ui/inone/screens/tasks/inone_new_task_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 91 | InOneTaskDetailsScreen | `mobile/lib/approved_ui/inone/screens/tasks/inone_task_details_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |
| 92 | InOneTasksListScreen | `mobile/lib/approved_ui/inone/screens/tasks/inone_tasks_list_screen.dart` | YES | NOT MAPPED | NOT MAPPED | NO DIRECT REF | 0 | NONE | NO CONTRACT ROW | no endpoint mapped |

## Current integration decisions

- Feed is connected through `InOneFeedHostScreen`, `InOneFeedPostDetailScreen` and typed repository methods for feed reads, comments and likes. Production post creation/upload remains intentionally gated; no upload/worker/decoder gate is enabled here.
- Calls has existing Engine B REST control/signaling and Flutter WebRTC source, but media remains fail-closed until the independent call-device identity trust anchor, signed transcript and actual DTLS fingerprint verification are approved and implemented. The Calls tab is now made visible with a precise blocked state; this does not represent media acceptance.
- First-contact Accept/Block remains absent from canonical API/store and active message UI. Do not invent endpoints or infer contact acceptance from a room membership.
- Google/Apple provider endpoints exist but the production runtime did not pass configured provider client audiences into Engine B. This branch adds environment-backed audience wiring and config tests; native provider SDK callbacks and the real OAuth audience IDs are still required.

## Remaining work

1. Regenerate interaction registry against this exact main lineage and map all 92 approved screens, including stable IDs and actions.
2. Trace every row with a contract ID through typed Flutter caller, exact server handler, store operation, DB tables/migrations and negative ACL tests.
3. Add executable host-navigation tests for every screen intended to be reachable.
4. Resolve all 58 unmatched approved screens; do not treat Beta 2 placeholders as Beta 1 functionality, but retain their visibility per owner policy.
5. Run Android/iOS screen navigation and visual/runtime acceptance on the exact final SHA.
