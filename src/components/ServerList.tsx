import { useEffect, useState } from 'react';
import { Plus, Hash } from 'lucide-react';
import { supabase, Server } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface ServerListProps {
  selectedServerId: string | null;
  onSelectServer: (serverId: string) => void;
  onCreateServer: () => void;
}

export function ServerList({ selectedServerId, onSelectServer, onCreateServer }: ServerListProps) {
  const { user } = useAuth();
  const [servers, setServers] = useState<Server[]>([]);

  useEffect(() => {
    if (!user) return;

    loadServers();

    const subscription = supabase
      .channel('server_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'server_members',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          loadServers();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [user]);

  const loadServers = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from('server_members')
      .select('server_id, servers(*)')
      .eq('user_id', user.id);

    if (error) {
      console.error('Error loading servers:', error);
      return;
    }

    const serversList = data
      .map((item: { servers: Server }) => item.servers)
      .filter(Boolean);

    setServers(serversList);

    if (serversList.length > 0 && !selectedServerId) {
      onSelectServer(serversList[0].id);
    }
  };

  return (
    <div className="w-20 bg-slate-900 flex flex-col items-center py-3 gap-2">
      {servers.map((server) => (
        <button
          key={server.id}
          onClick={() => onSelectServer(server.id)}
          className={`w-14 h-14 rounded-2xl flex items-center justify-center font-semibold transition-all hover:rounded-xl ${
            selectedServerId === server.id
              ? 'bg-blue-600 text-white rounded-xl'
              : 'bg-slate-700 text-slate-300 hover:bg-blue-600 hover:text-white'
          }`}
          title={server.name}
        >
          {server.name.substring(0, 2).toUpperCase()}
        </button>
      ))}

      <button
        onClick={onCreateServer}
        className="w-14 h-14 rounded-2xl bg-slate-700 text-green-400 flex items-center justify-center hover:bg-green-600 hover:text-white transition-all hover:rounded-xl"
        title="Create Server"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
