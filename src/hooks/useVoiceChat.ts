import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface PeerConnection {
  userId: string;
  connection: RTCPeerConnection;
}

export function useVoiceChat(channelId: string | null) {
  const { user } = useAuth();
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());
  const signalingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const configuration: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  const cleanup = () => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }

    peerConnections.current.forEach((pc) => pc.close());
    peerConnections.current.clear();

    if (signalingChannel.current) {
      signalingChannel.current.unsubscribe();
      signalingChannel.current = null;
    }

    setRemoteStreams(new Map());
  };

  const joinChannel = async () => {
    if (!channelId || !user) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      setLocalStream(stream);

      signalingChannel.current = supabase.channel(`voice_signaling_${channelId}`);

      signalingChannel.current
        .on('broadcast', { event: 'offer' }, async ({ payload }) => {
          if (payload.to === user.id) {
            await handleOffer(payload.from, payload.offer);
          }
        })
        .on('broadcast', { event: 'answer' }, async ({ payload }) => {
          if (payload.to === user.id) {
            await handleAnswer(payload.from, payload.answer);
          }
        })
        .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
          if (payload.to === user.id) {
            await handleIceCandidate(payload.from, payload.candidate);
          }
        })
        .on('broadcast', { event: 'user-joined' }, async ({ payload }) => {
          if (payload.userId !== user.id) {
            await createOffer(payload.userId, stream);
          }
        })
        .on('broadcast', { event: 'user-left' }, ({ payload }) => {
          if (payload.userId !== user.id) {
            removePeer(payload.userId);
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            signalingChannel.current?.send({
              type: 'broadcast',
              event: 'user-joined',
              payload: { userId: user.id },
            });
          }
        });
    } catch (error) {
      console.error('Error joining voice channel:', error);
      throw error;
    }
  };

  const createOffer = async (targetUserId: string, stream: MediaStream) => {
    if (!user) return;

    const peerConnection = new RTCPeerConnection(configuration);
    peerConnections.current.set(targetUserId, peerConnection);

    stream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, stream);
    });

    peerConnection.ontrack = (event) => {
      const remoteStream = event.streams[0];
      setRemoteStreams((prev) => {
        const newMap = new Map(prev);
        newMap.set(targetUserId, remoteStream);
        return newMap;
      });
    };

    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        signalingChannel.current?.send({
          type: 'broadcast',
          event: 'ice-candidate',
          payload: {
            from: user.id,
            to: targetUserId,
            candidate: event.candidate,
          },
        });
      }
    };

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    signalingChannel.current?.send({
      type: 'broadcast',
      event: 'offer',
      payload: {
        from: user.id,
        to: targetUserId,
        offer,
      },
    });
  };

  const handleOffer = async (fromUserId: string, offer: RTCSessionDescriptionInit) => {
    if (!user || !localStream) return;

    const peerConnection = new RTCPeerConnection(configuration);
    peerConnections.current.set(fromUserId, peerConnection);

    localStream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, localStream);
    });

    peerConnection.ontrack = (event) => {
      const remoteStream = event.streams[0];
      setRemoteStreams((prev) => {
        const newMap = new Map(prev);
        newMap.set(fromUserId, remoteStream);
        return newMap;
      });
    };

    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        signalingChannel.current?.send({
          type: 'broadcast',
          event: 'ice-candidate',
          payload: {
            from: user.id,
            to: fromUserId,
            candidate: event.candidate,
          },
        });
      }
    };

    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    signalingChannel.current?.send({
      type: 'broadcast',
      event: 'answer',
      payload: {
        from: user.id,
        to: fromUserId,
        answer,
      },
    });
  };

  const handleAnswer = async (fromUserId: string, answer: RTCSessionDescriptionInit) => {
    const peerConnection = peerConnections.current.get(fromUserId);
    if (peerConnection) {
      await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
    }
  };

  const handleIceCandidate = async (fromUserId: string, candidate: RTCIceCandidateInit) => {
    const peerConnection = peerConnections.current.get(fromUserId);
    if (peerConnection) {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }
  };

  const removePeer = (userId: string) => {
    const peerConnection = peerConnections.current.get(userId);
    if (peerConnection) {
      peerConnection.close();
      peerConnections.current.delete(userId);
    }

    setRemoteStreams((prev) => {
      const newMap = new Map(prev);
      newMap.delete(userId);
      return newMap;
    });
  };

  const leaveChannel = () => {
    if (signalingChannel.current && user) {
      signalingChannel.current.send({
        type: 'broadcast',
        event: 'user-left',
        payload: { userId: user.id },
      });
    }

    cleanup();
  };

  const toggleMute = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
      }
    }
  };

  return {
    joinChannel,
    leaveChannel,
    toggleMute,
    localStream,
    remoteStreams,
  };
}
