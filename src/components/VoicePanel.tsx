import { useEffect, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import { supabase, VoiceParticipant, Channel } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useVoiceChat } from '../hooks/useVoiceChat';

interface VoicePanelProps {
  channelId: string | null;
  channelType: 'text' | 'voice' | null;
}

export function VoicePanel({ channelId, channelType }: VoicePanelProps) {
  const { user } = useAuth();
  const [channel, setChannel] = useState<Channel | null>(null);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const {
    joinChannel,
    leaveChannel,
    toggleMute,
    localStream,
    remoteStreams,
  } = useVoiceChat(channelId);

  useEffect(() => {
    if (!channelId || channelType !== 'voice') {
      if (isConnected) {
        handleLeaveChannel();
      }
      return;
    }

    loadChannel();
    loadParticipants();

    const subscription = supabase
      .channel(`voice_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'voice_participants',
          filter: `channel_id=eq.${channelId}`,
        },
        () => {
          loadParticipants();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [channelId, channelType]);

  const loadChannel = async () => {
    if (!channelId) return;

    const { data, error } = await supabase
      .from('channels')
      .select('*')
      .eq('id', channelId)
      .maybeSingle();

    if (error) {
      console.error('Error loading channel:', error);
      return;
    }

    setChannel(data);
  };

  const loadParticipants = async () => {
    if (!channelId) return;

    const { data, error } = await supabase
      .from('voice_participants')
      .select('*, profiles(*)')
      .eq('channel_id', channelId);

    if (error) {
      console.error('Error loading participants:', error);
      return;
    }

    setParticipants(data || []);
  };

  const handleJoinChannel = async () => {
    if (!channelId || !user) return;

    try {
      await joinChannel();

      const { error } = await supabase.from('voice_participants').insert({
        channel_id: channelId,
        user_id: user.id,
        is_muted: false,
      });

      if (error) throw error;

      setIsConnected(true);
    } catch (error) {
      console.error('Error joining voice channel:', error);
    }
  };

  const handleLeaveChannel = async () => {
    if (!channelId || !user) return;

    try {
      leaveChannel();

      const { error } = await supabase
        .from('voice_participants')
        .delete()
        .eq('channel_id', channelId)
        .eq('user_id', user.id);

      if (error) throw error;

      setIsConnected(false);
      setIsMuted(false);
    } catch (error) {
      console.error('Error leaving voice channel:', error);
    }
  };

  const handleToggleMute = async () => {
    if (!channelId || !user) return;

    const newMutedState = !isMuted;
    toggleMute();
    setIsMuted(newMutedState);

    try {
      const { error } = await supabase
        .from('voice_participants')
        .update({ is_muted: newMutedState })
        .eq('channel_id', channelId)
        .eq('user_id', user.id);

      if (error) throw error;
    } catch (error) {
      console.error('Error updating mute status:', error);
    }
  };

  if (!channelId || channelType !== 'voice') {
    return null;
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-700">
      <div className="h-12 px-4 shadow-md flex items-center border-b border-slate-800">
        <h3 className="font-semibold text-white flex items-center gap-2">
          <Volume2 className="w-5 h-5 text-slate-400" />
          {channel?.name || 'Voice Channel'}
        </h3>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-2">
          {participants.map((participant) => (
            <div
              key={participant.user_id}
              className="flex items-center gap-3 p-3 bg-slate-600 rounded-lg"
            >
              <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold">
                {participant.profiles?.username?.substring(0, 2).toUpperCase() || 'U'}
              </div>
              <div className="flex-1">
                <div className="font-semibold text-white">
                  {participant.profiles?.username || 'User'}
                </div>
              </div>
              {participant.is_muted ? (
                <MicOff className="w-5 h-5 text-red-400" />
              ) : (
                <Mic className="w-5 h-5 text-green-400" />
              )}
            </div>
          ))}

          {participants.length === 0 && !isConnected && (
            <div className="text-center text-slate-400 py-8">
              No one is in this voice channel
            </div>
          )}
        </div>
      </div>

      <div className="p-4 bg-slate-800 border-t border-slate-900">
        {!isConnected ? (
          <button
            onClick={handleJoinChannel}
            className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Volume2 className="w-5 h-5" />
            Join Voice Channel
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <button
                onClick={handleToggleMute}
                className={`flex-1 py-3 font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 ${
                  isMuted
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-slate-600 hover:bg-slate-500 text-white'
                }`}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                {isMuted ? 'Unmute' : 'Mute'}
              </button>
              <button
                onClick={handleLeaveChannel}
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <PhoneOff className="w-5 h-5" />
                Disconnect
              </button>
            </div>
            <div className="text-xs text-slate-400 text-center">
              Connected to voice channel
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
