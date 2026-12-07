import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardRoomSnapshot } from '../types';

export interface ChessVoiceSignalPayload {
  roomId: string;
  fromUserId: string;
  signal: {
    kind: 'offer' | 'answer' | 'ice-candidate';
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  };
}

export interface ChessVoiceControls {
  micEnabled: boolean;
  micBusy: boolean;
  speakerMuted: boolean;
  autoplayBlocked: boolean;
  peerConnected: boolean;
  micError: string;
  hasOpponent: boolean;
  opponentName: string;
  opponentMicOpen: boolean;
  voiceUserIds: string[];
  toggleMic: () => Promise<void>;
  toggleSpeakerMute: () => void;
  resumeBlockedAudio: () => void;
  stopVoice: () => void;
  remoteAudioRef: React.RefObject<HTMLAudioElement | null>;
}

interface UseChessVoiceOptions {
  meId: string;
  onlineRoom: BoardRoomSnapshot | null;
  onSendBoardWs: (payload: Record<string, unknown>) => void;
  onRegisterSignalHandler?: (handler: ((payload: ChessVoiceSignalPayload) => void) | null) => void;
}

export function useChessVoice({
  meId,
  onlineRoom,
  onSendBoardWs,
  onRegisterSignalHandler,
}: UseChessVoiceOptions): ChessVoiceControls {
  const [micEnabled, setMicEnabled] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const [micError, setMicError] = useState('');

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pcRoomIdRef = useRef<string | null>(null);
  const pcOpponentIdRef = useRef<string | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  const micEnabledRef = useRef(micEnabled);
  const speakerMutedRef = useRef(speakerMuted);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);

  const roomRef = useRef(onlineRoom);
  roomRef.current = onlineRoom;

  const sendWsRef = useRef(onSendBoardWs);
  sendWsRef.current = onSendBoardWs;

  const opponentSeat =
    onlineRoom?.seats.find((s) => !s.isBot && s.userId && s.userId !== meId) || null;
  const opponentUserId = opponentSeat?.userId || null;
  const opponentName = opponentSeat?.name || '';
  const voiceUserIds = onlineRoom?.voiceUserIds || [];
  const opponentMicOpen = Boolean(opponentUserId && voiceUserIds.includes(opponentUserId));

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = speakerMuted;
    }
  }, [speakerMuted]);

  const closePeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pcRoomIdRef.current = null;
    pcOpponentIdRef.current = null;
    pendingCandidatesRef.current = [];
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    setPeerConnected(false);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  }, []);

  const stopLocalMicStream = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    micEnabledRef.current = false;
    setMicEnabled(false);
  }, []);

  const stopVoice = useCallback(() => {
    const currRoomId = roomRef.current?.id;
    const wasActive = micEnabledRef.current;
    stopLocalMicStream();
    closePeerConnection();
    setMicError('');
    setAutoplayBlocked(false);
    if (wasActive && currRoomId) {
      sendWsRef.current({
        type: 'board:voice_toggle',
        roomId: currRoomId,
        active: false,
      });
    }
  }, [stopLocalMicStream, closePeerConnection]);

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingCandidatesRef.current.splice(0, pendingCandidatesRef.current.length);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidates
      }
    }
  }, []);

  const attachLocalTrackToPeer = useCallback(
    async (pc: RTCPeerConnection, stream: MediaStream) => {
      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack) return;

      const transceivers = pc.getTransceivers();
      const audioTransceiver = transceivers.find(
        (t) => t.sender.track?.kind === 'audio' || t.receiver.track?.kind === 'audio'
      );

      if (audioTransceiver) {
        audioTransceiver.direction = 'sendrecv';
        await audioTransceiver.sender.replaceTrack(audioTrack);
        return;
      }

      const existingSender = pc
        .getSenders()
        .find((s) => s.track?.kind === 'audio' || s.track === null);
      if (existingSender) {
        await existingSender.replaceTrack(audioTrack);
        return;
      }

      pc.addTrack(audioTrack, stream);
    },
    []
  );

  const negotiateOffer = useCallback(
    async (pc: RTCPeerConnection, roomId: string, targetUserId: string) => {
      if (makingOfferRef.current) return;
      makingOfferRef.current = true;
      try {
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        sendWsRef.current({
          type: 'board:voice_signal',
          roomId,
          targetUserId,
          signal: {
            kind: 'offer',
            sdp: pc.localDescription || offer,
          },
        });
      } catch {
        // ignore negotiation race; polite peer flow handles retries
      } finally {
        makingOfferRef.current = false;
      }
    },
    []
  );

  const ensurePeer = useCallback(
    (roomId: string, targetUserId: string): RTCPeerConnection => {
      if (
        pcRef.current &&
        pcRoomIdRef.current === roomId &&
        pcOpponentIdRef.current === targetUserId &&
        pcRef.current.signalingState !== 'closed'
      ) {
        return pcRef.current;
      }

      closePeerConnection();
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;
      pcRoomIdRef.current = roomId;
      pcOpponentIdRef.current = targetUserId;

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWsRef.current({
            type: 'board:voice_signal',
            roomId,
            targetUserId,
            signal: {
              kind: 'ice-candidate',
              candidate: ev.candidate,
            },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setPeerConnected(st === 'connected');
        if (st === 'failed' || st === 'closed') {
          setPeerConnected(false);
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0] || new MediaStream([ev.track]);
        const audioEl = remoteAudioRef.current;
        if (audioEl) {
          audioEl.srcObject = remoteStream;
          audioEl.muted = speakerMutedRef.current;
          audioEl
            .play()
            .then(() => {
              setAutoplayBlocked(false);
            })
            .catch(() => {
              setAutoplayBlocked(true);
            });
        }
      };

      return pc;
    },
    [closePeerConnection]
  );

  // Handle incoming WebRTC voice signals from server
  const handleSignal = useCallback(
    async (payload: ChessVoiceSignalPayload) => {
      const currRoom = roomRef.current;
      if (!currRoom || payload.roomId !== currRoom.id || !payload.fromUserId || !payload.signal) {
        return;
      }
      const currOpponent = currRoom.seats.find(
        (s) => !s.isBot && s.userId && s.userId !== meId
      )?.userId;
      if (!currOpponent || payload.fromUserId !== currOpponent) {
        return;
      }

      const pc = ensurePeer(payload.roomId, payload.fromUserId);
      const polite = meId < payload.fromUserId;
      const { signal } = payload;

      try {
        if (signal.kind === 'offer' && signal.sdp) {
          const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
          ignoreOfferRef.current = !polite && offerCollision;
          if (ignoreOfferRef.current) return;

          if (offerCollision) {
            await Promise.all([
              pc.setLocalDescription({ type: 'rollback' }),
              pc.setRemoteDescription(new RTCSessionDescription(signal.sdp)),
            ]);
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          }

          await flushPendingCandidates(pc);

          if (localStreamRef.current && micEnabledRef.current) {
            await attachLocalTrackToPeer(pc, localStreamRef.current);
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWsRef.current({
            type: 'board:voice_signal',
            roomId: payload.roomId,
            targetUserId: payload.fromUserId,
            signal: {
              kind: 'answer',
              sdp: pc.localDescription || answer,
            },
          });
        } else if (signal.kind === 'answer' && signal.sdp) {
          if (pc.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingCandidates(pc);
        } else if (signal.kind === 'ice-candidate' && signal.candidate) {
          if (ignoreOfferRef.current) return;
          if (!pc.remoteDescription) {
            pendingCandidatesRef.current.push(signal.candidate);
            return;
          }
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
        }
      } catch {
        // ignore malformed or stale signaling packets
      }
    },
    [meId, ensurePeer, flushPendingCandidates, attachLocalTrackToPeer]
  );

  // Register handler with parent WebSocket dispatcher
  useEffect(() => {
    if (!onRegisterSignalHandler) return;
    onRegisterSignalHandler(handleSignal);
    return () => {
      onRegisterSignalHandler(null);
    };
  }, [onRegisterSignalHandler, handleSignal]);

  // Reset / re-establish peer when room or human opponent changes
  useEffect(() => {
    if (!onlineRoom?.id) {
      stopLocalMicStream();
      closePeerConnection();
      setMicError('');
      setAutoplayBlocked(false);
      return;
    }

    if (!opponentUserId) {
      closePeerConnection();
      return;
    }

    if (
      pcRoomIdRef.current &&
      (pcRoomIdRef.current !== onlineRoom.id || pcOpponentIdRef.current !== opponentUserId)
    ) {
      closePeerConnection();
    }

    // If user already opened mic in lobby before friend joined, automatically offer audio to arriving friend
    if (micEnabledRef.current && localStreamRef.current) {
      const pc = ensurePeer(onlineRoom.id, opponentUserId);
      attachLocalTrackToPeer(pc, localStreamRef.current)
        .then(() => negotiateOffer(pc, onlineRoom.id, opponentUserId))
        .catch(() => {});
    }
  }, [
    onlineRoom?.id,
    opponentUserId,
    stopLocalMicStream,
    closePeerConnection,
    ensurePeer,
    attachLocalTrackToPeer,
    negotiateOffer,
  ]);

  // Clean up mic & WebRTC peer on unmount
  useEffect(() => {
    return () => {
      const currRoomId = roomRef.current?.id;
      const wasActive = micEnabledRef.current;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
      micEnabledRef.current = false;
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (wasActive && currRoomId) {
        sendWsRef.current({
          type: 'board:voice_toggle',
          roomId: currRoomId,
          active: false,
        });
      }
    };
  }, []);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;

    // Unlock audio element playback on direct user interaction
    if (remoteAudioRef.current?.srcObject) {
      remoteAudioRef.current
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {});
    }

    // Turn OFF mic
    if (micEnabledRef.current) {
      stopLocalMicStream();
      setMicError('');
      if (pcRef.current) {
        for (const sender of pcRef.current.getSenders()) {
          if (sender.track?.kind === 'audio') {
            sender.replaceTrack(null).catch(() => {});
          }
        }
        for (const t of pcRef.current.getTransceivers()) {
          if (t.receiver.track?.kind === 'audio' && t.direction === 'sendrecv') {
            t.direction = 'recvonly';
          }
        }
      }
      sendWsRef.current({
        type: 'board:voice_toggle',
        roomId: room.id,
        active: false,
      });
      return;
    }

    // Turn ON mic
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setMicError('متصفحك لا يدعم الوصول للميكروفون أو يحتاج اتصالاً آمناً.');
      return;
    }

    setMicBusy(true);
    setMicError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // Verify room didn't close while waiting for permission
      if (!roomRef.current || roomRef.current.id !== room.id) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = stream;
      micEnabledRef.current = true;
      setMicEnabled(true);

      sendWsRef.current({
        type: 'board:voice_toggle',
        roomId: room.id,
        active: true,
      });

      const currOpponent = roomRef.current.seats.find(
        (s) => !s.isBot && s.userId && s.userId !== meId
      )?.userId;
      if (currOpponent) {
        const pc = ensurePeer(room.id, currOpponent);
        await attachLocalTrackToPeer(pc, stream);
        await negotiateOffer(pc, room.id, currOpponent);
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicError('تم رفض إذن الميكروفون. اسمح للتطبيق باستخدام المايك من إعدادات المتصفح.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicError('لم يتم العثور على ميكروفون متصل بجهازك.');
      } else {
        setMicError('تعذر تشغيل الميكروفون حالياً، تأكد من صلاحيات الصوت.');
      }
    } finally {
      setMicBusy(false);
    }
  }, [meId, stopLocalMicStream, ensurePeer, attachLocalTrackToPeer, negotiateOffer]);

  const toggleSpeakerMute = useCallback(() => {
    setSpeakerMuted((prev) => {
      const next = !prev;
      speakerMutedRef.current = next;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = next;
        if (!next && remoteAudioRef.current.srcObject) {
          remoteAudioRef.current
            .play()
            .then(() => setAutoplayBlocked(false))
            .catch(() => setAutoplayBlocked(true));
        }
      }
      return next;
    });
  }, []);

  const resumeBlockedAudio = useCallback(() => {
    if (!remoteAudioRef.current) return;
    remoteAudioRef.current.muted = speakerMutedRef.current;
    remoteAudioRef.current
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  }, []);

  return {
    micEnabled,
    micBusy,
    speakerMuted,
    autoplayBlocked,
    peerConnected,
    micError,
    hasOpponent: Boolean(opponentUserId),
    opponentName,
    opponentMicOpen,
    voiceUserIds,
    toggleMic,
    toggleSpeakerMute,
    resumeBlockedAudio,
    stopVoice,
    remoteAudioRef,
  };
}
