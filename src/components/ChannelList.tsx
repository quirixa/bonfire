import { useEffect, useState } from 'react';
import { Hash, Volume2, Settings, UserPlus, LogOut } from 'lucide-react';
import { supabase, Channel, Server } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface ChannelListProps {
  serverId: string | null;
  selectedChannelId: string | null;
  onSelectChannel: (channelId: string) => void;
  onShowInvite: () => void;
  onLeaveServer: () => void;
}

export function ChannelList({
  serverId,
  selectedChannelId,
  onSelectChannel,
  onShowInvite,
  onLeaveServer,
}: ChannelListProps) {
  const { signOut } = useAuth();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [server, setServer] = useState<Server | null>(null);

  useEffect(() => {
    if (!serverId) return;

    loadServer();
    loadChannels();

    const subscription = supabase
      .channel(`channels_${serverId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'channels',
          filter: `server_id=eq.${serverId}`,
        },
        () => {
          loadChannels();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [serverId]);

  const loadServer = async () => {
    if (!serverId) return;

    const { data, error } = await supabase
      .from('servers')
      .select('*')
      .eq('id', serverId)
      .maybeSingle();

    if (error) {
      console.error('Error loading server:', error);
      return;
    }

    setServer(data);
  };

  const loadChannels = async () => {
    if (!serverId) return;

    const { data, error } = await supabase
      .from('channels')
      .select('*')
      .eq('server_id', serverId)
      .order('position');

    if (error) {
      console.error('Error loading channels:', error);
      return;
    }

    setChannels(data || []);

    if (data && data.length > 0 && !selectedChannelId) {
      const textChannel = data.find((c) => c.type === 'text');
      if (textChannel) {
        onSelectChannel(textChannel.id);
      }
    }
  };

  const textChannels = channels.filter((c) => c.type === 'text');
  const voiceChannels = channels.filter((c) => c.type === 'voice');

  return (
    <div className="w-60 bg-slate-800 flex flex-col">
      <div className="h-12 px-4 shadow-md flex items-center justify-between border-b border-slate-900">
        <h2 className="font-semibold text-white truncate">{server?.name || 'Server'}</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={onShowInvite}
            className="p-1.5 hover:bg-slate-700 rounded text-slate-400 hover:text-white transition-colors"
            title="Invite People"
          >
            <UserPlus className="w-4 h-4" />
          </button>
          <button
            onClick={onLeaveServer}
            className="p-1.5 hover:bg-slate-700 rounded text-slate-400 hover:text-red-400 transition-colors"
            title="Leave Server"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        <div className="mb-4">
          <div className="px-2 mb-1 text-xs font-semibold text-slate-400 uppercase">
            Text Channels
          </div>
          {textChannels.map((channel) => (
            <button
              key={channel.id}
              onClick={() => onSelectChannel(channel.id)}
              className={`w-full px-2 py-1.5 rounded flex items-center gap-2 text-left transition-colors ${
                selectedChannelId === channel.id
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-300'
              }`}
            >
              <Hash className="w-5 h-5 flex-shrink-0" />
              <span className="truncate">{channel.name}</span>
            </button>
          ))}
        </div>

        <div>
          <div className="px-2 mb-1 text-xs font-semibold text-slate-400 uppercase">
            Voice Channels
          </div>
          {voiceChannels.map((channel) => (
            <button
              key={channel.id}
              onClick={() => onSelectChannel(channel.id)}
              className={`w-full px-2 py-1.5 rounded flex items-center gap-2 text-left transition-colors ${
                selectedChannelId === channel.id
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-300'
              }`}
            >
              <Volume2 className="w-5 h-5 flex-shrink-0" />
              <span className="truncate">{channel.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="h-14 px-2 bg-slate-900 flex items-center justify-between border-t border-slate-950">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
            {server?.name?.substring(0, 1).toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white truncate">
              {server?.name || 'User'}
            </div>
            <div className="text-xs text-slate-400">Online</div>
          </div>
        </div>
        <button
          onClick={() => signOut()}
          className="p-2 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors flex-shrink-0"
          title="Sign Out"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
