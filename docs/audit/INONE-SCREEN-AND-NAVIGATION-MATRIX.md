# InOne screen and navigation matrix

Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. Source import inventory completed; complete navigation/runtime audit NOT_AUDITED.

## Reconciled registries

- Approved UI registry: 92 screen widget classes. All destination files exist in main.
- Interaction registry: 41 records, 181 action definitions; scope {"beta1":35,"beta2":3,"shared":2,"api_only":1}. Base SHA 8be933b0a364a97f5a56df1040187a97fd1b4c42 is stale vs current main 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4.
- Approved widgets and interaction entries overlap; do not add them as unique counts.
- Historical 2026-12-13 report's 39 records/119 callbacks (94 tested, 13 not wired, 12 blocked) refers to its old SHA and is not current evidence.
- 2026-12-16 import report states import/analyzer/registry checks prove source integrity, not host routing/backend integration. It identifies 33 exact overlaps and 59 widgets without exact filename match.

## Approved 92-screen catalogue

| # | Screen class | Main source path | Navigation | API | Tests/runtime | Status |
|---:|---|---|---|---|---|---|
| 1 | InOneRequestsAdminScreen | mobile/lib/approved_ui/inone/screens/admin/ps01_requests_admin_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 2 | InOneRequestAdminDetailsScreen | mobile/lib/approved_ui/inone/screens/admin/ps02_request_admin_details_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 3 | InOneRequestDecisionScreen | mobile/lib/approved_ui/inone/screens/admin/ps03_request_decision_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 4 | InOneLoginScreen | mobile/lib/approved_ui/inone/screens/auth/sc01_login_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 5 | InOneRegisterEmailScreen | mobile/lib/approved_ui/inone/screens/auth/sc02_register_email_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 6 | InOneEmailCodeScreen | mobile/lib/approved_ui/inone/screens/auth/sc03_email_code_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 7 | InOneCreateAccountScreen | mobile/lib/approved_ui/inone/screens/auth/sc04_create_account_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 8 | InOneProviderNicknameScreen | mobile/lib/approved_ui/inone/screens/auth/sc06_provider_nickname_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 9 | InOneRecoveryStartScreen | mobile/lib/approved_ui/inone/screens/auth/sc07_recovery_start_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 10 | InOneRecoveryConfirmScreen | mobile/lib/approved_ui/inone/screens/auth/sc08_recovery_confirm_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 11 | InOneNewPasswordScreen | mobile/lib/approved_ui/inone/screens/auth/sc09_new_password_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 12 | InOneNotYouScreen | mobile/lib/approved_ui/inone/screens/auth/sc10_not_you_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 13 | InOneLoginWaitingScreen | mobile/lib/approved_ui/inone/screens/auth/sc11_login_waiting_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 14 | InOneLogoutScreen | mobile/lib/approved_ui/inone/screens/auth/sc12_logout_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 15 | InOneAvailabilityScreen | mobile/lib/approved_ui/inone/screens/calendar/inone_availability_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 16 | InOneCalendarDayScreen | mobile/lib/approved_ui/inone/screens/calendar/inone_calendar_day_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 17 | InOneCalendarMonthScreen | mobile/lib/approved_ui/inone/screens/calendar/inone_calendar_month_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 18 | InOneCalendarWeekScreen | mobile/lib/approved_ui/inone/screens/calendar/inone_calendar_week_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 19 | InOneEventDetailsScreen | mobile/lib/approved_ui/inone/screens/calendar/inone_event_details_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 20 | InOneNewEventScreen | mobile/lib/approved_ui/inone/screens/calendar/inone_new_event_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 21 | InOneActiveCallScreen | mobile/lib/approved_ui/inone/screens/calls/inone_active_call_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 22 | InOneIncomingCallScreen | mobile/lib/approved_ui/inone/screens/calls/inone_active_call_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 23 | InOneCallDetailsScreen | mobile/lib/approved_ui/inone/screens/calls/inone_call_details_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 24 | InOneCallsScreen | mobile/lib/approved_ui/inone/screens/calls/inone_calls_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 25 | InOneContactCardScreen | mobile/lib/approved_ui/inone/screens/contact_card/inone_contact_card_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 26 | InOneContactSearchScreen | mobile/lib/approved_ui/inone/screens/contacts/inone_contact_search_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 27 | InOneAddLeadScreen | mobile/lib/approved_ui/inone/screens/crm/inone_add_lead_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 28 | InOneAddNoteScreen | mobile/lib/approved_ui/inone/screens/crm/inone_add_note_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 29 | InOneLeadCardScreen | mobile/lib/approved_ui/inone/screens/crm/inone_lead_card_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 30 | InOneMoveStageSheet | mobile/lib/approved_ui/inone/screens/crm/inone_move_stage_sheet.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 31 | InOneFeedScreen | mobile/lib/approved_ui/inone/screens/feed/inone_feed_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 32 | InOneNewPostScreen | mobile/lib/approved_ui/inone/screens/feed/inone_new_post_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 33 | InOnePostAudienceScreen | mobile/lib/approved_ui/inone/screens/feed/inone_post_audience_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 34 | InOnePostCommentsScreen | mobile/lib/approved_ui/inone/screens/feed/inone_post_comments_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 35 | InOneProfileLookScreen | mobile/lib/approved_ui/inone/screens/feed/inone_profile_look_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 36 | InOneFileDetailsScreen | mobile/lib/approved_ui/inone/screens/files/inone_file_details_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 37 | InOneFileShareScreen | mobile/lib/approved_ui/inone/screens/files/inone_file_share_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 38 | InOneFilesScreen | mobile/lib/approved_ui/inone/screens/files/inone_files_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 39 | InOneFolderScreen | mobile/lib/approved_ui/inone/screens/files/inone_folder_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 40 | InOneUploadScreen | mobile/lib/approved_ui/inone/screens/files/inone_upload_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 41 | InOneGroupInfoScreen | mobile/lib/approved_ui/inone/screens/groups/inone_group_info_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 42 | InOneGroupMembersScreen | mobile/lib/approved_ui/inone/screens/groups/inone_group_members_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 43 | InOneGroupsScreen | mobile/lib/approved_ui/inone/screens/groups/inone_groups_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 44 | InOneInvitationsScreen | mobile/lib/approved_ui/inone/screens/groups/inone_invitations_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 45 | InOneNewGroupScreen | mobile/lib/approved_ui/inone/screens/groups/inone_new_group_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 46 | InOneChatThreadScreen | mobile/lib/approved_ui/inone/screens/main/inone_chat_thread_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 47 | InOneDealDetailScreen | mobile/lib/approved_ui/inone/screens/main/inone_deal_detail_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 48 | InOneDealsBoardScreen | mobile/lib/approved_ui/inone/screens/main/inone_deals_board_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 49 | InOneEmptyStatesScreen | mobile/lib/approved_ui/inone/screens/main/inone_empty_states_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 50 | InOneLeadsScreen | mobile/lib/approved_ui/inone/screens/main/inone_leads_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 51 | InOneLoadingErrorScreen | mobile/lib/approved_ui/inone/screens/main/inone_loading_error_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 52 | InOneMessagesScreen | mobile/lib/approved_ui/inone/screens/main/inone_messages_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 53 | InOneNotificationsScreen | mobile/lib/approved_ui/inone/screens/main/inone_notifications_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 54 | InOneOrgProfileScreen | mobile/lib/approved_ui/inone/screens/main/inone_org_profile_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 55 | InOneProfileScreen | mobile/lib/approved_ui/inone/screens/main/inone_profile_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 56 | InOneWorkspaceScreen | mobile/lib/approved_ui/inone/screens/main/inone_workspace_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 57 | InOneLeaveOrgScreen | mobile/lib/approved_ui/inone/screens/organizations/inone_leave_org_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 58 | InOneMembersRolesScreen | mobile/lib/approved_ui/inone/screens/organizations/inone_members_roles_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 59 | InOneMyOrganizationsScreen | mobile/lib/approved_ui/inone/screens/organizations/inone_my_organizations_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 60 | InOneOrgJournalScreen | mobile/lib/approved_ui/inone/screens/organizations/inone_org_journal_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 61 | InOneOrgLinksScreen | mobile/lib/approved_ui/inone/screens/organizations/inone_org_links_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 62 | InOneOrgSettingsScreen | mobile/lib/approved_ui/inone/screens/organizations/inone_org_settings_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 63 | InOneNewRequestScreen | mobile/lib/approved_ui/inone/screens/organizations/rq01_new_request_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 64 | InOneRequestDocumentsScreen | mobile/lib/approved_ui/inone/screens/organizations/rq02_request_documents_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 65 | InOneMyRequestsScreen | mobile/lib/approved_ui/inone/screens/organizations/rq03_my_requests_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 66 | InOneRequestDetailsScreen | mobile/lib/approved_ui/inone/screens/organizations/rq04_request_details_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 67 | InOneProfileOtherScreen | mobile/lib/approved_ui/inone/screens/profile/inone_profile_other_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 68 | InOneProjectCardScreen | mobile/lib/approved_ui/inone/screens/projects/inone_project_card_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 69 | InOneProjectsListScreen | mobile/lib/approved_ui/inone/screens/projects/inone_projects_list_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 70 | InOneChangeNicknameScreen | mobile/lib/approved_ui/inone/screens/settings/inone_change_nickname_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 71 | InOneContactInfoScreen | mobile/lib/approved_ui/inone/screens/settings/inone_contact_info_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 72 | InOneDevicesScreen | mobile/lib/approved_ui/inone/screens/settings/inone_devices_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 73 | InOneGroupPermissionsScreen | mobile/lib/approved_ui/inone/screens/settings/inone_group_permissions_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 74 | InOneGroupSettingsScreen | mobile/lib/approved_ui/inone/screens/settings/inone_group_settings_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 75 | InOneHelpScreen | mobile/lib/approved_ui/inone/screens/settings/inone_help_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 76 | InOneLanguageScreen | mobile/lib/approved_ui/inone/screens/settings/inone_language_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 77 | InOneLinkedAccountsScreen | mobile/lib/approved_ui/inone/screens/settings/inone_linked_accounts_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 78 | InOneNotificationSettingsScreen | mobile/lib/approved_ui/inone/screens/settings/inone_notification_settings_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 79 | InOnePrivacyScreen | mobile/lib/approved_ui/inone/screens/settings/inone_privacy_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 80 | InOneProfileSettingsScreen | mobile/lib/approved_ui/inone/screens/settings/inone_profile_settings_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 81 | InOneSecurityScreen | mobile/lib/approved_ui/inone/screens/settings/inone_security_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 82 | InOneSettingsScreen | mobile/lib/approved_ui/inone/screens/settings/inone_settings_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 83 | InOneStorageScreen | mobile/lib/approved_ui/inone/screens/settings/inone_storage_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 84 | InOneNotificationsSettingsScreen | mobile/lib/approved_ui/inone/screens/settings/st01_notifications_settings_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 85 | InOneSystemStatusScreen | mobile/lib/approved_ui/inone/screens/settings/st02_system_status_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 86 | InOneBannersStatesScreen | mobile/lib/approved_ui/inone/screens/settings/st03_banners_states_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 87 | InOneSindyAccessScreen | mobile/lib/approved_ui/inone/screens/sindy/inone_sindy_access_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 88 | InOneSindyHistoryScreen | mobile/lib/approved_ui/inone/screens/sindy/inone_sindy_history_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 89 | InOneKanbanBoardScreen | mobile/lib/approved_ui/inone/screens/tasks/inone_kanban_board_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 90 | InOneNewTaskScreen | mobile/lib/approved_ui/inone/screens/tasks/inone_new_task_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 91 | InOneTaskDetailsScreen | mobile/lib/approved_ui/inone/screens/tasks/inone_task_details_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |
| 92 | InOneTasksListScreen | mobile/lib/approved_ui/inone/screens/tasks/inone_tasks_list_screen.dart | NOT_AUDITED | NOT_CONFIRMED | IMPLEMENTED_UNVERIFIED |

## Interaction coverage registry

| ID | Scope | Source file | API contract | Actions | Navigation | Status |
|---|---|---|---|---:|---|---|
| PS-01 | beta1 | lib/ui_dart_source/screens/admin/ps01_requests_admin_screen.dart | PS-01 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| PS-02 | beta1 | lib/ui_dart_source/screens/admin/ps02_request_admin_details_screen.dart | PS-02 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| PS-03 | beta1 | lib/ui_dart_source/screens/admin/ps03_request_decision_screen.dart | PS-03 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-01 | beta1 | lib/ui_dart_source/screens/auth/sc01_login_screen.dart | SC-01 | 6 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-02 | beta1 | lib/ui_dart_source/screens/auth/sc02_register_email_screen.dart | SC-02 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-03 | beta1 | lib/ui_dart_source/screens/auth/sc03_email_code_screen.dart | SC-03 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-04 | beta1 | lib/ui_dart_source/screens/auth/sc04_create_account_screen.dart | SC-04 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-06 | beta1 | lib/ui_dart_source/screens/auth/sc06_provider_nickname_screen.dart | SC-06 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-07 | beta1 | lib/ui_dart_source/screens/auth/sc07_recovery_start_screen.dart | SC-07 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-08 | beta1 | lib/ui_dart_source/screens/auth/sc08_recovery_confirm_screen.dart | SC-08 | 1 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-09 | beta1 | lib/ui_dart_source/screens/auth/sc09_new_password_screen.dart | SC-09 | 2 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-10 | beta1 | lib/ui_dart_source/screens/auth/sc10_not_you_screen.dart | SC-10 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-11 | beta1 | lib/ui_dart_source/screens/auth/sc11_login_waiting_screen.dart | SC-11 | 2 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-12 | beta1 | lib/ui_dart_source/screens/auth/sc12_logout_screen.dart | SC-12 | 2 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| CH-02 | beta1 | lib/ui_dart_source/screens/main/inone_chat_thread_screen.dart | CH-02 | 9 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| B2-CRM-DEAL-DETAIL | beta2 | lib/ui_dart_source/screens/main/inone_deal_detail_screen.dart | — | 5 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| B2-CRM-DEALS-BOARD | beta2 | lib/ui_dart_source/screens/main/inone_deals_board_screen.dart | — | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SHARED-EMPTY-STATES | shared | lib/ui_dart_source/screens/main/inone_empty_states_screen.dart | — | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SCREEN-195 | beta1 | lib/ui_dart_source/screens/main/inone_leave_organization_screen.dart | OR-01 | 5 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SHARED-LOADING-ERROR | shared | lib/ui_dart_source/screens/main/inone_loading_error_screen.dart | — | 1 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SCREEN-190 | beta1 | lib/ui_dart_source/screens/main/inone_my_organizations_screen.dart | OR-01 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| D06 | beta1 | lib/ui_dart_source/screens/main/inone_notifications_screen.dart | — | 7 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| OR-01 | beta1 | lib/ui_dart_source/screens/main/inone_org_profile_screen.dart | OR-01 | 10 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| PR-01 | beta1 | lib/ui_dart_source/screens/main/inone_profile_screen.dart | PR-01 | 7 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-00 | beta1 | lib/ui_dart_source/screens/main/inone_workspace_screen.dart | SC-00 | 6 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| CH-01 | beta1 | lib/ui_dart_source/screens/main/inone_messages_screen.dart | CH-01 | 8 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| B2-CRM-LEADS | beta2 | lib/ui_dart_source/screens/main/inone_leads_screen.dart | — | 6 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| RQ-01 | beta1 | lib/ui_dart_source/screens/organizations/rq01_new_request_screen.dart | RQ-01 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| RQ-02 | beta1 | lib/ui_dart_source/screens/organizations/rq02_request_documents_screen.dart | RQ-02 | 6 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| RQ-03 | beta1 | lib/ui_dart_source/screens/organizations/rq03_my_requests_screen.dart | RQ-03 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| RQ-04 | beta1 | lib/ui_dart_source/screens/organizations/rq04_request_details_screen.dart | RQ-04 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| ST-01 | beta1 | lib/ui_dart_source/screens/settings/st01_notifications_settings_screen.dart | ST-01 | 2 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| ST-02 | beta1 | lib/ui_dart_source/screens/settings/st02_system_status_screen.dart | ST-02 | 1 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| ST-03 | beta1 | lib/ui_dart_source/screens/settings/st03_banners_states_screen.dart | ST-03 | 1 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| SC-05 | api_only | API-only | SC-05 | 0 | NOT_AUDITED | BLOCKED |
| SR-01 | beta1 | lib/ui_dart_source/screens/main/inone_people_search_screen.dart | SR-01 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| GR-01 | beta1 | lib/ui_dart_source/screens/main/inone_group_search_screen.dart | GR-01 | 4 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| GR-02 | beta1 | lib/ui_dart_source/screens/main/inone_group_create_screen.dart | GR-02 | 3 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| GR-04 | beta1 | lib/ui_dart_source/screens/main/inone_group_details_screen.dart | GR-04 | 11 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| D100 | beta1 | lib/approved_ui/inone/screens/feed/inone_feed_screen.dart | — | 6 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |
| FEED-DETAIL | beta1 | lib/ui_dart_source/screens/main/inone_feed_post_detail_screen.dart | — | 14 | NOT_AUDITED | IMPLEMENTED_UNVERIFIED |

## Known evidence and gaps

- Active shell: mobile/lib/app/inone_mobile_app.dart, entry mobile/lib/main.dart. Barrel export or widget class is not route evidence.
- The first explicitly documented approved host route hookup is organization journal using existing owner/admin organizationAdminLog(orgId); device adapter existed without proven final route in that report.
- SC-05 is API-only with no screen file.
- Historical screen inventory found first-contact Accept/Block missing, provider auth host verification blocked, notification center route unconfirmed, CRM screens not connected to active API.
- Recheck these on current main before treating historical gaps as current facts.

## Required route proof

For each screen: stable ID → active route → callback → typed repository/native bridge → server endpoint → authorization result → UI state. Verify loading, empty, error, offline, retry, duplicate-submit and destructive confirmation. Reconcile test names to exact-SHA test output and physical Android/iOS runtime. No screen is marked ACCEPTED here.
