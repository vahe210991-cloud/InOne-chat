import 'package:flutter/material.dart';

import '../../../core/network/api_exception.dart';
import '../../models/inone_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';

/// Screen 195 · leave the selected organization using the existing Beta 1.0 API.
class InOneLeaveOrganizationScreen extends StatefulWidget {
  const InOneLeaveOrganizationScreen({
    super.key,
    required this.organizationName,
    required this.locale,
    required this.onBack,
    required this.onTab,
    required this.onLeave,
    this.purgeReady = false,
  });

  final String organizationName;
  final String locale;
  final VoidCallback onBack;
  final ValueChanged<InOneTab> onTab;
  final Future<void> Function() onLeave;
  /// Remains false until the full multi-device organization purge is connected.
  final bool purgeReady;

  @override
  State<InOneLeaveOrganizationScreen> createState() =>
      _InOneLeaveOrganizationScreenState();
}

class _InOneLeaveOrganizationScreenState
    extends State<InOneLeaveOrganizationScreen> {
  bool _submitting = false;
  String? _error;

  String _copy(String hy, String ru, String en) => switch (widget.locale) {
        'hy' => hy,
        'ru' => ru,
        _ => en,
      };

  String _failure(ApiException error) => switch (error.code) {
        'last_owner' => _copy(
            'Կազմակերպությունից դուրս գալուց առաջ նշանակեք մեկ այլ սեփականատեր։ Վերջին սեփականատերը չի կարող դուրս գալ։',
            'Перед выходом назначьте другого владельца. Последний владелец не может покинуть организацию.',
            'Assign another owner before leaving. The last owner cannot leave the organization.',
          ),
        'owns_rooms' => _copy(
            'Դուրս գալուց առաջ փոխանցեք ձեզ պատկանող սենյակների սեփականությունը։',
            'Перед выходом передайте владение комнатами организации.',
            'Transfer ownership of your organization rooms before leaving.',
          ),
        _ when error.code == 'network_unavailable' ||
            error.code == 'request_timeout' =>
          _copy(
            'Կապ չկա։ Ստուգեք ինտերնետը և կրկին փորձեք։',
            'Нет соединения. Проверьте интернет и повторите попытку.',
            'Connection unavailable. Check your network and try again.',
          ),
        _ when error.statusCode == 404 => _copy(
            'Կազմակերպությունը կամ ձեր անդամակցությունն այլևս հասանելի չէ։',
            'Организация или ваше членство больше недоступны.',
            'The organization or your membership is no longer available.',
          ),
        _ => _copy(
            'Չհաջողվեց դուրս գալ կազմակերպությունից։ Փորձեք կրկին։',
            'Не удалось выйти из организации. Попробуйте ещё раз.',
            'Could not leave the organization. Please try again.',
          ),
      };

  Future<void> _confirmAndLeave() async {
    if (_submitting) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_copy(
          'Դո՞ւրս գալ կազմակերպությունից',
          'Выйти из организации?',
          'Leave organization?',
        )),
        content: Text(_copy(
          'Դուրս գալուց հետո կազմակերպության բոլոր տեղային տվյալները կհեռացվեն հաշվի սարքերից։ Այլ կազմակերպությունների և անձնական տվյալները կմնան։',
          'При выходе все локальные данные организации будут удалены с устройств аккаунта. Данные других организаций и личная информация сохранятся.',
          'Leaving will erase all local data belonging to this organization from the account’s devices. Personal data and other organizations remain untouched.',
        )),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(_copy('Չեղարկել', 'Отмена', 'Cancel')),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(_copy('Դուրս գալ', 'Выйти', 'Leave')),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onLeave();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = _failure(error));
    } catch (_) {
      if (mounted) {
        setState(() => _error = _copy(
          'Չհաջողվեց կատարել գործողությունը։ Փորձեք կրկին։',
          'Не удалось выполнить операцию. Попробуйте ещё раз.',
          'The operation could not be completed. Please try again.',
        ));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneShell(
      nav: InOneBottomNav(
        selected: null,
        onSelected: widget.onTab,
        availableTabs: const {InOneTab.messages, InOneTab.profile},
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                InOneIconAction(
                  icon: InOneIcons.back,
                  semanticLabel: _copy('Հետ', 'Назад', 'Back'),
                  onTap: _submitting ? () {} : widget.onBack,
                  size: 28,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    _copy('Կազմակերպությունից դուրս գալ', 'Выход из организации', 'Leave organization'),
                    style: InOneText.style(17, FontWeight.w700, c.text),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 22),
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: c.fill,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: c.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.warning_amber_rounded, color: c.brand, size: 28),
                  const SizedBox(height: 12),
                  Text(
                    widget.organizationName,
                    style: InOneText.style(15, FontWeight.w700, c.text),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _copy(
                      'Դուրս գալուց հետո կազմակերպության սենյակների սերվերային հասանելիությունը կանջատվի։ Սարքում պահված պատմությունը չի ջնջվի։',
                      'После выхода серверный доступ к комнатам организации будет отключён. История, уже сохранённая на устройстве, не удаляется.',
                      'After leaving, server-side access to this organization’s rooms will be disabled. History already stored on your device is not erased.',
                    ),
                    style: InOneText.style(12, FontWeight.w400, c.sub, height: 1.5),
                  ),
                ],
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 14),
              Text(_error!, style: InOneText.style(12, FontWeight.w600, c.danger)),
            ],
            if (!widget.purgeReady) ...[
              const SizedBox(height: 16),
              Text(
                _copy(
                  'Անվտանգ մաքրումը դեռ միացված չէ։ Ելքը ժամանակավորապես անհասանելի է։',
                  'Полная очистка данных на всех устройствах ещё не подключена. Выход временно недоступен.',
                  'Complete data erasure across all devices is not connected yet. Leaving is temporarily unavailable.',
                ),
                style: InOneText.style(12, FontWeight.w600, c.danger, height: 1.5),
              ),
            ],
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _submitting || !widget.purgeReady ? null : _confirmAndLeave,
              style: FilledButton.styleFrom(
                backgroundColor: c.danger,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              child: _submitting
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Text(_copy('Դուրս գալ կազմակերպությունից', 'Выйти из организации', 'Leave organization')),
            ),
          ],
        ),
      ),
    );
  }
}
