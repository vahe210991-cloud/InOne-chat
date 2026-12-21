import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';

import '../../../core/data/inone_beta1_flows.dart';
import '../../../core/data/inone_repositories.dart';

class InOneAudioCallScreen extends StatefulWidget {
  /// Must remain false until B1-CALL-05 is implemented and independently reviewed.
  static const bool identityBindingVerified = false;
  const InOneAudioCallScreen({
    super.key,
    required this.repositories,
    required this.roomId,
    required this.outgoing,
    required this.onBack,
    this.initialCall,
  });

  final InOneRepositories repositories;
  final String roomId;
  final bool outgoing;
  final InOneAudioCall? initialCall;
  final VoidCallback onBack;

  @override
  State<InOneAudioCallScreen> createState() => _InOneAudioCallScreenState();
}

class _InOneAudioCallScreenState extends State<InOneAudioCallScreen> {
  final RTCVideoRenderer _remoteRenderer = RTCVideoRenderer();
  final List<RTCIceCandidate> _pendingCandidates = [];
  final Random _random = Random.secure();

  RTCPeerConnection? _peer;
  MediaStream? _localStream;
  InOneAudioCall? _call;
  Timer? _pollTimer;
  int _lastSequence = 0;
  bool _remoteDescriptionSet = false;
  bool _muted = false;
  bool _busy = false;
  bool _cleaned = false;
  bool _rendererInitialized = false;
  bool _failureInProgress = false;
  bool _pollInFlight = false;
  String _status = 'Preparing audio call';
  String? _error;

  bool get _terminal => _call != null &&
      const {'ended', 'declined', 'expired'}.contains(_call!.state);

  @override
  void initState() {
    super.initState();
    _call = widget.initialCall;
    if (!InOneAudioCallScreen.identityBindingVerified) {
      _status = widget.outgoing ? 'Preparing secure call' : 'Incoming audio call';
      _error = 'This device has not completed call identity verification. Answer remains available, but secure media will not start until the peer DTLS fingerprint is authenticated.';
    }
    if (widget.outgoing) {
      unawaited(_startOutgoing());
    } else {
      _status = 'Incoming audio call';
    }
  }

  Future<void> _startOutgoing() async {
    if (_busy) return;
    if (!InOneAudioCallScreen.identityBindingVerified) {
      _showRecoverableError('Call identity verification is not ready. No call was started.');
      return;
    }
    setState(() {
      _busy = true;
      _status = 'Calling…';
    });
    try {
      final clientCallId = List.generate(
        24,
        (_) => '0123456789abcdefghijklmnopqrstuvwxyz'[_random.nextInt(36)],
      ).join();
      final call = await widget.repositories.startAudioCall(widget.roomId, clientCallId);
      if (!mounted) return;
      setState(() => _call = call);
      await _preparePeer(call);
      await _createAndSendOffer();
      _startPolling();
    } catch (error) {
      _fail('Could not start audio call: $error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _acceptIncoming() async {
    final call = _call;
    if (call == null || _busy) return;
    if (!InOneAudioCallScreen.identityBindingVerified) {
      _showRecoverableError('Call identity verification is not ready. The incoming call remains unanswered.');
      return;
    }
    setState(() {
      _busy = true;
      _status = 'Connecting…';
    });
    var acceptedByServer = false;
    try {
      final accepted = await widget.repositories.transitionAudioCall(call.callId, 'answer');
      acceptedByServer = true;
      if (!mounted) return;
      setState(() => _call = accepted);
      await _preparePeer(accepted);
      _startPolling();
    } catch (error) {
      final message = 'Could not answer audio call: $error';
      if (acceptedByServer) {
        _fail(message);
      } else {
        _showRecoverableError(message);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _declineIncoming() async {
    final call = _call;
    if (call == null || _busy) return;
    setState(() => _busy = true);
    try {
      await widget.repositories.transitionAudioCall(call.callId, 'decline');
    } catch (_) {
      // The call may already have expired or been ended by the caller.
    } finally {
      await _cleanup();
      if (mounted) widget.onBack();
    }
  }

  Future<void> _preparePeer(InOneAudioCall call) async {
    if (!InOneAudioCallScreen.identityBindingVerified) {
      throw StateError('DTLS device identity binding has not been accepted');
    }
    await _remoteRenderer.initialize();
    _rendererInitialized = true;
    if (!mounted || _cleaned) {
      _rendererInitialized = false;
      await _remoteRenderer.dispose();
      throw StateError('Audio call screen is no longer active');
    }

    final iceServers = call.iceServers.isEmpty
        ? <Map<String, dynamic>>[
            {'urls': ['stun:stun.l.google.com:19302']},
          ]
        : call.iceServers;
    final peer = await createPeerConnection({
      'iceServers': iceServers,
      'sdpSemantics': 'unified-plan',
    });
    if (!mounted || _cleaned) {
      await peer.close();
      await peer.dispose();
      throw StateError('Audio call screen is no longer active');
    }
    _peer = peer;

    peer.onIceCandidate = (candidate) {
      final value = candidate.candidate;
      if (value == null || value.isEmpty) return;
      unawaited(widget.repositories.sendAudioCallSignal(call.callId, {
        'type': 'ice',
        'candidate': value,
        if (candidate.sdpMid != null) 'sdpMid': candidate.sdpMid,
        if (candidate.sdpMLineIndex != null) 'sdpMLineIndex': candidate.sdpMLineIndex,
      }).catchError((Object error) {
        if (mounted) _fail('Audio network negotiation failed: $error');
        return 0;
      }));
    };

    peer.onTrack = (event) {
      if (event.streams.isNotEmpty && mounted && !_cleaned) {
        setState(() => _remoteRenderer.srcObject = event.streams.first);
      }
    };

    peer.onConnectionState = (state) {
      final value = state.toString().split('.').last.toLowerCase();
      if (!mounted || _cleaned) return;
      if (value == 'rtcpeerconnectionstateconnected' || value == 'connected') {
        setState(() => _status = 'Connected');
      } else if (value.contains('failed')) {
        _fail('Audio connection failed. Check your network and try again.');
      } else if (value.contains('disconnected')) {
        setState(() => _status = 'Reconnecting…');
      }
    };

    final stream = await navigator.mediaDevices.getUserMedia({
      'audio': true,
      'video': false,
    });
    if (!mounted || _cleaned) {
      for (final track in stream.getTracks()) {
        try {
          await track.stop();
        } catch (_) {
          // Continue releasing the remaining tracks.
        }
      }
      try {
        await stream.dispose();
      } catch (_) {
        // The stream may already have been released by the platform.
      }
      throw StateError('Audio call screen is no longer active');
    }
    _localStream = stream;
    for (final track in stream.getAudioTracks()) {
      if (!mounted || _cleaned) {
        throw StateError('Audio call screen is no longer active');
      }
      await peer.addTrack(track, stream);
    }
  }

  Future<void> _createAndSendOffer() async {
    final peer = _peer;
    final call = _call;
    if (peer == null || call == null) return;
    final offer = await peer.createOffer({
      'offerToReceiveAudio': true,
      'offerToReceiveVideo': false,
    });
    await peer.setLocalDescription(offer);
    await widget.repositories.sendAudioCallSignal(call.callId, {
      'type': 'offer',
      'sdp': offer.sdp,
    });
  }

  Future<void> _handleSignal(Map<String, dynamic> signal) async {
    final peer = _peer;
    final call = _call;
    if (peer == null || call == null) return;
    switch (signal['type']) {
      case 'offer':
        if (widget.outgoing) return;
        final sdp = signal['sdp'];
        if (sdp is! String || sdp.isEmpty) return;
        await peer.setRemoteDescription(RTCSessionDescription(sdp, 'offer'));
        _remoteDescriptionSet = true;
        await _flushCandidates();
        final answer = await peer.createAnswer({
          'offerToReceiveAudio': true,
          'offerToReceiveVideo': false,
        });
        await peer.setLocalDescription(answer);
        await widget.repositories.sendAudioCallSignal(call.callId, {
          'type': 'answer',
          'sdp': answer.sdp,
        });
        if (mounted) setState(() => _status = 'Connecting…');
        break;
      case 'answer':
        if (!widget.outgoing) return;
        final sdp = signal['sdp'];
        if (sdp is! String || sdp.isEmpty) return;
        await peer.setRemoteDescription(RTCSessionDescription(sdp, 'answer'));
        _remoteDescriptionSet = true;
        await _flushCandidates();
        if (mounted) setState(() => _status = 'Connecting…');
        break;
      case 'ice':
        final candidate = signal['candidate'];
        if (candidate is! String || candidate.isEmpty) return;
        final ice = RTCIceCandidate(
          candidate,
          signal['sdpMid'] as String?,
          signal['sdpMLineIndex'] as int?,
        );
        if (_remoteDescriptionSet) {
          await peer.addCandidate(ice);
        } else {
          _pendingCandidates.add(ice);
        }
        break;
    }
  }

  Future<void> _flushCandidates() async {
    final peer = _peer;
    if (peer == null) return;
    final pending = List<RTCIceCandidate>.from(_pendingCandidates);
    _pendingCandidates.clear();
    for (final candidate in pending) {
      await peer.addCandidate(candidate);
    }
  }

  void _startPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      unawaited(_pollSignals());
    });
  }

  Future<void> _pollSignals() async {
    final call = _call;
    if (!InOneAudioCallScreen.identityBindingVerified || call == null || _terminal || !mounted || _pollInFlight) return;
    _pollInFlight = true;
    try {
      final page = await widget.repositories.audioCallSignals(call.callId, after: _lastSequence);
      if (!mounted) return;
      for (final item in page.signals) {
        final sequence = item['sequence'];
        final signal = item['signal'];
        if (sequence is! num || signal is! Map) continue;
        // Advance only after applying the signal. A transient WebRTC failure must
        // leave the sequence eligible for retry rather than silently dropping it.
        await _handleSignal(Map<String, dynamic>.from(signal));
        _lastSequence = max(_lastSequence, sequence.toInt());
      }
      if (const {'ended', 'declined', 'expired'}.contains(page.call.state)) {
        setState(() {
          _call = page.call;
          _status = switch (page.call.state) {
            'declined' => 'Call declined',
            'expired' => 'Call expired',
            _ => 'Call ended',
          };
        });
        _pollTimer?.cancel();
        await _cleanup();
      }
    } catch (error) {
      if (mounted && !_terminal) setState(() => _error = 'Connection interrupted. Retrying…');
    } finally {
      _pollInFlight = false;
    }
  }

  Future<void> _toggleMute() async {
    _muted = !_muted;
    for (final track in _localStream?.getAudioTracks() ?? <MediaStreamTrack>[]) {
      track.enabled = !_muted;
    }
    if (mounted) setState(() {});
  }

  Future<void> _hangUp() async {
    final call = _call;
    if (call != null && !_terminal) {
      try {
        await widget.repositories.transitionAudioCall(call.callId, 'end');
      } catch (_) {
        // The other participant or expiry may already have ended the call.
      }
    }
    await _cleanup();
    if (mounted) widget.onBack();
  }

  void _showRecoverableError(String message) {
    if (!mounted || _cleaned) return;
    setState(() {
      _error = message;
      _status = 'Answer unavailable';
    });
  }

  void _fail(String message) {
    if (!mounted || _failureInProgress || _cleaned) return;
    _failureInProgress = true;
    setState(() {
      _error = message;
      _status = 'Call unavailable';
    });
    unawaited(_abortFailedCall());
  }

  Future<void> _abortFailedCall() async {
    final call = _call;
    if (call != null && !_terminal) {
      try {
        await widget.repositories.transitionAudioCall(call.callId, 'end');
      } catch (_) {
        // Expiry or the other participant may already have closed the call.
      }
    }
    await _cleanup();
    _failureInProgress = false;
  }

  Future<void> _cleanup() async {
    if (_cleaned) return;
    _cleaned = true;
    _pollTimer?.cancel();
    _pollTimer = null;

    final stream = _localStream;
    _localStream = null;
    for (final track in stream?.getTracks() ?? <MediaStreamTrack>[]) {
      try {
        await track.stop();
      } catch (_) {
        // Continue releasing the remaining tracks.
      }
    }
    try {
      await stream?.dispose();
    } catch (_) {
      // The stream may already have been released by the platform.
    }

    final peer = _peer;
    _peer = null;
    try {
      await peer?.close();
    } catch (_) {
      // Continue releasing the peer connection resources.
    }
    try {
      await peer?.dispose();
    } catch (_) {
      // The peer may already have been disposed by the platform.
    }

    if (_rendererInitialized) {
      _rendererInitialized = false;
      try {
        _remoteRenderer.srcObject = null;
        await _remoteRenderer.dispose();
      } catch (_) {
        // Renderer cleanup is best-effort.
      }
    }
  }

  @override
  void dispose() {
    unawaited(_cleanup());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final call = _call;
    final incoming = !widget.outgoing && call != null && call.state == 'ringing';
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: incoming ? _declineIncoming : _hangUp,
        ),
        title: const Text('Audio call'),
      ),
      body: Stack(
        children: [
          if (_rendererInitialized)
            Offstage(
              child: SizedBox(
                width: 1,
                height: 1,
                child: RTCVideoView(_remoteRenderer),
              ),
            ),
          Center(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const CircleAvatar(radius: 42, child: Icon(Icons.call, size: 34)),
                  const SizedBox(height: 20),
                  Text(_status, style: Theme.of(context).textTheme.titleLarge, textAlign: TextAlign.center),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, textAlign: TextAlign.center, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                  ],
                  const SizedBox(height: 34),
                  if (incoming) ...[
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        FilledButton.tonalIcon(
                          onPressed: _busy ? null : _declineIncoming,
                          icon: const Icon(Icons.call_end),
                          label: const Text('Decline'),
                        ),
                        const SizedBox(width: 16),
                        FilledButton.icon(
                          onPressed: _busy ? null : _acceptIncoming,
                          icon: const Icon(Icons.call),
                          label: const Text('Answer'),
                        ),
                      ],
                    ),
                  ] else if (call != null && !_terminal) ...[
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        IconButton.filledTonal(
                          onPressed: _toggleMute,
                          icon: Icon(_muted ? Icons.mic_off : Icons.mic),
                          tooltip: _muted ? 'Unmute' : 'Mute',
                        ),
                        const SizedBox(width: 24),
                        IconButton.filled(
                          style: IconButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error),
                          onPressed: _hangUp,
                          icon: const Icon(Icons.call_end),
                          tooltip: 'End call',
                        ),
                      ],
                    ),
                  ] else ...[
                    FilledButton(onPressed: widget.onBack, child: const Text('Close')),
                  ],
                  if (_busy) ...[
                    const SizedBox(height: 20),
                    const CircularProgressIndicator(),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
