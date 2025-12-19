import { useEffect, useState } from 'react';
import { X, Copy, Check } from 'lucide-react';
import { supabase, Server } from '../lib/supabase';

interface InviteModalProps {
  serverId: string;
  onClose: () => void;
}

export function InviteModal({ serverId, onClose }: InviteModalProps) {
  const [server, setServer] = useState<Server | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadServer();
  }, [serverId]);

  const loadServer = async () => {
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

  const handleCopy = () => {
    if (server) {
      navigator.clipboard.writeText(server.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-slate-800 rounded-lg shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-slate-700">
          <h2 className="text-xl font-bold text-white">Invite People</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Invite Code
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={server?.invite_code || ''}
                readOnly
                className="flex-1 px-4 py-3 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none"
              />
              <button
                onClick={handleCopy}
                className="px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2"
              >
                {copied ? (
                  <>
                    <Check className="w-5 h-5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-5 h-5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-400">
              Share this code with friends to invite them to your server
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
