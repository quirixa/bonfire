import { useState } from 'react';
import { Plus } from 'lucide-react';
import { ServerList } from './ServerList';
import { ChannelList } from './ChannelList';
import { ChatArea } from './ChatArea';
import { VoicePanel } from './VoicePanel';
import { CreateServerModal } from './CreateServerModal';
import { JoinServerModal } from './JoinServerModal';
import { InviteModal } from './InviteModal';
import { useAuth } from '../contexts/AuthContext';
import { supabase, Channel } from '../lib/supabase';

export function MainApp() {
  const { user } = useAuth();
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [selectedChannelType, setSelectedChannelType] = useState<'text' | 'voice' | null>(null);
  const [showCreateServer, setShowCreateServer] = useState(false);
  const [showJoinServer, setShowJoinServer] = useState(false);
  const [showInvite, setShowInvite] = useState(false);

  const handleSelectServer = (serverId: string) => {
    setSelectedServerId(serverId);
    setSelectedChannelId(null);
    setSelectedChannelType(null);
  };

  const handleSelectChannel = async (channelId: string) => {
    const { data: channel } = await supabase
      .from('channels')
      .select('type')
      .eq('id', channelId)
      .maybeSingle();

    setSelectedChannelId(channelId);
    setSelectedChannelType(channel?.type || null);
  };

  const handleServerCreated = (serverId: string) => {
    setSelectedServerId(serverId);
  };

  const handleLeaveServer = async () => {
    if (!selectedServerId || !user) return;

    const confirmed = confirm('Are you sure you want to leave this server?');
    if (!confirmed) return;

    try {
      const { error } = await supabase
        .from('server_members')
        .delete()
        .eq('server_id', selectedServerId)
        .eq('user_id', user.id);

      if (error) throw error;

      setSelectedServerId(null);
      setSelectedChannelId(null);
      setSelectedChannelType(null);
    } catch (error) {
      console.error('Error leaving server:', error);
    }
  };

  return (
    <div className="h-screen flex bg-slate-900">
      <ServerList
        selectedServerId={selectedServerId}
        onSelectServer={handleSelectServer}
        onCreateServer={() => setShowCreateServer(true)}
      />

      {selectedServerId ? (
        <>
          <ChannelList
            serverId={selectedServerId}
            selectedChannelId={selectedChannelId}
            onSelectChannel={handleSelectChannel}
            onShowInvite={() => setShowInvite(true)}
            onLeaveServer={handleLeaveServer}
          />

          {selectedChannelType === 'text' ? (
            <ChatArea channelId={selectedChannelId} channelType={selectedChannelType} />
          ) : selectedChannelType === 'voice' ? (
            <VoicePanel channelId={selectedChannelId} channelType={selectedChannelType} />
          ) : (
            <div className="flex-1 flex items-center justify-center bg-slate-700 text-slate-400">
              Select a channel to get started
            </div>
          )}
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center bg-slate-700 text-slate-300 p-8">
          <div className="text-center max-w-md">
            <h2 className="text-2xl font-bold mb-4">Welcome!</h2>
            <p className="mb-6 text-slate-400">
              Create a server to start chatting with friends or join an existing one with an
              invite code.
            </p>
            <div className="flex gap-4 justify-center">
              <button
                onClick={() => setShowCreateServer(true)}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Create Server
              </button>
              <button
                onClick={() => setShowJoinServer(true)}
                className="px-6 py-3 bg-slate-600 hover:bg-slate-500 text-white font-semibold rounded-lg transition-colors"
              >
                Join Server
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateServer && (
        <CreateServerModal
          onClose={() => setShowCreateServer(false)}
          onSuccess={handleServerCreated}
        />
      )}

      {showJoinServer && (
        <JoinServerModal
          onClose={() => setShowJoinServer(false)}
          onSuccess={handleServerCreated}
        />
      )}

      {showInvite && selectedServerId && (
        <InviteModal serverId={selectedServerId} onClose={() => setShowInvite(false)} />
      )}
    </div>
  );
}
