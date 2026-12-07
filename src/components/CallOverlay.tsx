import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CallRecord, Conversation, User } from '../types';
import { formatDuration } from '../utils/api';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  me: User;
  users: User[];
  conversations: Conversation[];
  activeCall: CallRecord | null;
  incomingCall: CallRecord | null;
  wsRef: React.RefObject<WebSocket | null>;
  onAcceptIncoming: (call: CallRecord) => void;
  onRejectIncoming: (call: CallRecord) => void;
  onHangupActive: (call: CallRecord) => void;
}

type SoundMode = 'soft' | 'speaker' | 'muted';

export const CallOverlay: React.FC<CallOverlayProps> = ({
  me,
  users,
  conversations,
  activeCall,
  incomingCall,
  wsRef,
  onAcceptIncoming,
  onRejectIncoming,
  onHangupActive,
}) => {
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  // Headache-friendly audio controls: default to soft 25% volume and gentle ringtone
  const [ringMuted, setRingMuted] = useState(false);
  const [callVolume, setCallVolume] = useState(0.25);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [soundMode, setSoundMode] = useState<SoundMode>('soft');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const callVolumeRef = useRef(callVolume);
  const speakerMutedRef = useRef(speakerMuted);

  useEffect(() => {
    callVolumeRef.current = callVolume;
    speakerMutedRef.current = speakerMuted;
    const el = remoteVideoRef.current;
    if (el) {
      el.muted = speakerMuted;
      el.volume = speakerMuted ? 0 : Math.min(1, Math.max(0, callVolume));
    }
  }, [callVolume, speakerMuted, activeCall?.id]);

  // Reset ringtone mute state when a fresh incoming call arrives
  useEffect(() => {
    setRingMuted(false);
  }, [incomingCall?.id]);

  // Ultra-gentle, low-frequency synthesized ringtone (soft on ears/headache)
  useEffect(() => {
    if (!incomingCall || ringMuted) return;
    let ctx: AudioContext | null = null;
    let intervalId: number | null = null;
    try {
      ctx = new AudioContext();
      const ring = () => {
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(261.63, now);
        osc.frequency.setValueAtTime(329.63, now + 0.22);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.018, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.58);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.6);
      };
      ring();
      intervalId = window.setInterval(ring, 2800);
    } catch {
      // AudioContext blocked prior to gesture
    }
    return () => {
      if (intervalId) window.clearInterval(intervalId);
      ctx?.close().catch(() => {});
    };
  }, [incomingCall?.id, ringMuted]);

  // Active call duration timer
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setElapsedSec(0);
      return;
    }
    const start = activeCall.answeredAt || Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeCall?.id, activeCall?.status, activeCall?.answeredAt]);

  // Setup local media + WebRTC peer connections when call is active
  useEffect(() => {
    if (!activeCall) {
      for (const pc of peersRef.current.values()) pc.close();
      peersRef.current.clear();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setHasRemoteVideo(false);
      return;
    }

    let cancelled = false;

    const getLocalStream = async (): Promise<MediaStream> => {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: activeCall.callType === 'video',
        });
      } catch {
        // Fallback silent AudioContext stream so WebRTC works cleanly even without hardware permissions
        const ctx = new AudioContext();
        const dest = ctx.createMediaStreamDestination();
        return dest.stream;
      }
    };

    const createPeer = (targetUserId: string, stream: MediaStream, isInitiator: boolean) => {
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (ev) => {
        if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'call:signal',
              callId: activeCall.id,
              targetUserId,
              signal: { kind: 'ice-candidate', candidate: ev.candidate },
            })
          );
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0];
        if (remoteVideoRef.current && remoteStream) {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.muted = speakerMutedRef.current;
          remoteVideoRef.current.volume = speakerMutedRef.current
            ? 0
            : Math.min(1, Math.max(0, callVolumeRef.current));
          if (remoteStream.getVideoTracks().length > 0) {
            setHasRemoteVideo(true);
          }
        }
      };

      peersRef.current.set(targetUserId, pc);

      if (isInitiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'call:signal',
                  callId: activeCall.id,
                  targetUserId,
                  signal: { kind: 'offer', sdp: offer },
                })
              );
            }
          })
          .catch(() => {});
      }
      return pc;
    };

    const handleSignalMessage = async (event: MessageEvent) => {
      let data: {
        type?: string;
        callId?: string;
        fromUserId?: string;
        signal?: { kind: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
      };
      try {
        data = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (data.type !== 'call:signal' || data.callId !== activeCall.id || !data.fromUserId || !data.signal) {
        return;
      }
      const stream = localStreamRef.current;
      if (!stream) return;

      let pc = peersRef.current.get(data.fromUserId);
      if (!pc) {
        pc = createPeer(data.fromUserId, stream, false);
      }

      if (data.signal.kind === 'offer' && data.signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.signal.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        wsRef.current?.send(
          JSON.stringify({
            type: 'call:signal',
            callId: activeCall.id,
            targetUserId: data.fromUserId,
            signal: { kind: 'answer', sdp: answer },
          })
        );
      } else if (data.signal.kind === 'answer' && data.signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.signal.sdp));
      } else if (data.signal.kind === 'ice-candidate' && data.signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(data.signal.candidate)).catch(() => {});
      }
    };

    const ws = wsRef.current;
    ws?.addEventListener('message', handleSignalMessage);

    getLocalStream().then((stream) => {
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      if (activeCall.status === 'active' && activeCall.callerId === me.id) {
        for (const targetId of activeCall.targetUserIds) {
          if (!peersRef.current.has(targetId)) {
            createPeer(targetId, stream, true);
          }
        }
      }
    });

    return () => {
      cancelled = true;
      ws?.removeEventListener('message', handleSignalMessage);
    };
  }, [activeCall?.id, activeCall?.status, me.id, wsRef]);

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (stream) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = muted;
      });
    }
    setMuted((m) => !m);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (stream) {
      stream.getVideoTracks().forEach((t) => {
        t.enabled = cameraOff;
      });
    }
    setCameraOff((c) => !c);
  };

  const selectSoundMode = (mode: SoundMode) => {
    setSoundMode(mode);
    if (mode === 'soft') {
      setSpeakerMuted(false);
      setCallVolume(0.25);
    } else if (mode === 'speaker') {
      setSpeakerMuted(false);
      setCallVolume(1.0);
    } else {
      setSpeakerMuted(true);
    }
  };

  const handleVolumeSlider = (val: number) => {
    const clamped = Math.min(1, Math.max(0, val));
    setCallVolume(clamped);
    if (clamped === 0) {
      setSpeakerMuted(true);
      setSoundMode('muted');
    } else {
      setSpeakerMuted(false);
      setSoundMode(clamped >= 0.75 ? 'speaker' : 'soft');
    }
  };

  // Render Incoming Call Ringing Card
  if (incomingCall && !activeCall) {
    const caller = users.find((u) => u.id === incomingCall.callerId);
    const conv = conversations.find((c) => c.id === incomingCall.conversationId);
    const title = conv?.type === 'group' ? conv.name : caller?.fullName || 'متصل';

    return (
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-8 text-center text-white space-y-6 shadow-2xl">
          <div className="flex flex-col items-center gap-3">
            <Avatar
              src={conv?.type === 'group' ? conv.avatarUrl : caller?.avatarUrl}
              name={title}
              isGroup={conv?.type === 'group'}
              size="xl"
            />
            <div>
              <h3 className="text-xl font-bold">{title}</h3>
              <p className="text-sm text-emerald-400 mt-1">
                {incomingCall.callType === 'video'
                  ? 'مكالمة فيديو مجانية واردة...'
                  : 'مكالمة صوتية مجانية واردة...'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => onRejectIncoming(incomingCall)}
              className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition shadow-lg"
              aria-label="رفض المكالمة"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => onAcceptIncoming(incomingCall)}
              className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition shadow-lg"
              aria-label="قبول المكالمة"
            >
              {incomingCall.callType === 'video' ? (
                <Video className="w-6 h-6" />
              ) : (
                <Phone className="w-6 h-6" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRingMuted((m) => !m)}
            className="mx-auto px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 flex items-center justify-center gap-2 transition"
          >
            {ringMuted ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4" />}
            <span>{ringMuted ? 'تشغيل الرنين الهادئ' : 'كتم الرنين فوراً'}</span>
          </button>
        </div>
      </div>
    );
  }

  // Render Active / Outgoing Call Window
  if (!activeCall) return null;

  const conv = conversations.find((c) => c.id === activeCall.conversationId);
  const otherId =
    activeCall.callerId === me.id ? activeCall.targetUserIds[0] : activeCall.callerId;
  const otherUser = users.find((u) => u.id === otherId);
  const title = conv?.type === 'group' ? conv.name : otherUser?.fullName || 'مكالمة مجانية';
  const displayPercent = speakerMuted ? 0 : Math.round(callVolume * 100);

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-lg flex flex-col justify-between p-4 sm:p-6 text-white">
      {/* Top Info */}
      <div className="flex items-center justify-between max-w-4xl w-full mx-auto">
        <div>
          <h3 className="text-lg font-bold">{title}</h3>
          <p className="text-xs text-emerald-400 tabular-nums mt-0.5">
            {activeCall.status === 'ringing'
              ? 'جاري الاتصال...'
              : `متصل مجاناً · ${formatDuration(elapsedSec)}`}
          </p>
        </div>
        <span className="text-xs text-zinc-400">
          {activeCall.callType === 'video' ? 'مكالمة فيديو مشفرة' : 'مكالمة صوتية مجانية'}
        </span>
      </div>

      {/* Center Stage */}
      <div className="relative flex-1 max-w-4xl w-full mx-auto my-4 sm:my-6 rounded-3xl overflow-hidden bg-zinc-900 border border-zinc-800 flex items-center justify-center">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`w-full h-full object-cover ${hasRemoteVideo ? 'block' : 'hidden'}`}
        />
        {!hasRemoteVideo && (
          <div className="flex flex-col items-center gap-4 text-center p-6">
            <Avatar
              src={conv?.type === 'group' ? conv.avatarUrl : otherUser?.avatarUrl}
              name={title}
              isGroup={conv?.type === 'group'}
              size="xl"
            />
            <div>
              <p className="text-xl font-bold">{title}</p>
              <p className="text-sm text-zinc-400 mt-1">
                {activeCall.status === 'ringing'
                  ? 'في انتظار الرد...'
                  : soundMode === 'muted'
                    ? 'السماعة مكتومة مؤقتاً'
                    : soundMode === 'speaker'
                      ? 'وضع السبيكر العالي مفعّل'
                      : 'وضع الصوت الهادئ المريح للرأس مفعّل'}
              </p>
            </div>
          </div>
        )}

        {activeCall.callType === 'video' && (
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`absolute bottom-4 left-4 w-32 sm:w-44 aspect-[3/4] rounded-2xl object-cover border-2 border-zinc-700 bg-black ${
              cameraOff ? 'opacity-20' : 'opacity-100'
            }`}
          />
        )}
      </div>

      {/* Sound Comfort Bar (Soft / Speaker / Mute + Volume Slider) */}
      <div className="max-w-md w-full mx-auto mb-3 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => selectSoundMode('soft')}
            className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              soundMode === 'soft'
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            <Volume1 className="w-4 h-4 shrink-0" />
            <span>صوت خفيف</span>
          </button>

          <button
            type="button"
            onClick={() => selectSoundMode('speaker')}
            className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              soundMode === 'speaker'
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>سبيكر</span>
          </button>

          <button
            type="button"
            onClick={() => selectSoundMode('muted')}
            className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              soundMode === 'muted'
                ? 'bg-amber-600 text-white'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            <VolumeX className="w-4 h-4 shrink-0" />
            <span>كتم السماعة</span>
          </button>
        </div>

        <div className="flex items-center gap-3 px-1">
          <span className="text-[11px] text-zinc-400 whitespace-nowrap">مستوى الصوت</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={displayPercent}
            onChange={(e) => handleVolumeSlider(Number(e.target.value) / 100)}
            aria-label="مستوى صوت المكالمة"
            className="flex-1 accent-emerald-500 h-1.5 cursor-pointer"
          />
          <span className="text-xs font-semibold text-zinc-200 tabular-nums w-10 text-left">
            {displayPercent}%
          </span>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center justify-center gap-4 pb-2">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-13 h-13 rounded-full flex items-center justify-center transition ${
            muted ? 'bg-white text-zinc-900' : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          aria-label="كتم الميكروفون"
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {activeCall.callType === 'video' && (
          <button
            type="button"
            onClick={toggleCamera}
            className={`w-13 h-13 rounded-full flex items-center justify-center transition ${
              cameraOff ? 'bg-white text-zinc-900' : 'bg-zinc-800 text-white hover:bg-zinc-700'
            }`}
            aria-label="تبديل الكاميرا"
          >
            {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => onHangupActive(activeCall)}
          className="w-16 h-13 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition shadow-lg"
          aria-label="إنهاء المكالمة"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
