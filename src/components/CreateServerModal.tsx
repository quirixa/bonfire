import { useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface CreateServerModalProps {
  onClose: () => void;
  onSuccess: (serverId: string) => void;
}

export function CreateServerModal({ onClose, onSuccess }: CreateServerModalProps) {
  const { user } = useAuth();
  const [serverName, setServerName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverName.trim() || !user) return;

    setLoading(true);
    setError('');

    try {
      const { data: server, error: serverError } = await supabase
        .from('servers')
        .insert({
          name: serverName.trim(),
          owner_id: user.id,
        })
        .select()
        .single();

      if (serverError) throw serverError;

      const { error: memberError } = await supabase.from('server_members').insert({
        server_id: server.id,
        user_id: user.id,
      });

      if (memberError) throw memberError;

      const { error: textChannelError } = await supabase.from('channels').insert({
        server_id: server.id,
        name: 'general',
        type: 'text',
        position: 0,
      });

      if (textChannelError) throw textChannelError;

      const { error: voiceChannelError } = await supabase.from('channels').insert({
        server_id: server.id,
        name: 'Voice',
        type: 'voice',
        position: 1,
      });

      if (voiceChannelError) throw voiceChannelError;

      onSuccess(server.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-slate-800 rounded-lg shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-slate-700">
          <h2 className="text-xl font-bold text-white">Create Server</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Server Name
            </label>
            <input
              type="text"
              value={serverName}
              onChange={(e) => setServerName(e.target.value)}
              className="w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="My Awesome Server"
              required
              autoFocus
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!serverName.trim() || loading}
              className="flex-1 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
