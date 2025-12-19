import { useEffect, useState, useRef } from 'react';
import { Send } from 'lucide-react';
import { supabase, Message, Channel } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface ChatAreaProps {
  channelId: string | null;
  channelType: 'text' | 'voice' | null;
}

export function ChatArea({ channelId, channelType }: ChatAreaProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [channel, setChannel] = useState<Channel | null>(null);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!channelId || channelType !== 'text') {
      setMessages([]);
      return;
    }

    loadChannel();
    loadMessages();

    const subscription = supabase
      .channel(`messages_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          loadMessageWithProfile(payload.new.id);
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [channelId, channelType]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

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

  const loadMessages = async () => {
    if (!channelId) return;

    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(*)')
      .eq('channel_id', channelId)
      .order('created_at', { ascending: true })
      .limit(100);

    if (error) {
      console.error('Error loading messages:', error);
      return;
    }

    setMessages(data || []);
  };

  const loadMessageWithProfile = async (messageId: string) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(*)')
      .eq('id', messageId)
      .maybeSingle();

    if (error || !data) {
      console.error('Error loading message:', error);
      return;
    }

    setMessages((prev) => [...prev, data]);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newMessage.trim() || !channelId || !user || sending) return;

    setSending(true);
    const messageContent = newMessage.trim();
    setNewMessage('');

    try {
      const { error } = await supabase.from('messages').insert({
        channel_id: channelId,
        user_id: user.id,
        content: messageContent,
      });

      if (error) throw error;
    } catch (error) {
      console.error('Error sending message:', error);
      setNewMessage(messageContent);
    } finally {
      setSending(false);
    }
  };

  if (!channelId) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-700 text-slate-400">
        Select a channel to start chatting
      </div>
    );
  }

  if (channelType === 'voice') {
    return null;
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-700">
      <div className="h-12 px-4 shadow-md flex items-center border-b border-slate-800">
        <h3 className="font-semibold text-white flex items-center gap-2">
          <span className="text-slate-400">#</span>
          {channel?.name || 'Channel'}
        </h3>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => (
          <div key={message.id} className="flex gap-3 hover:bg-slate-700/50 -mx-2 px-2 py-1 rounded">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold flex-shrink-0">
              {message.profiles?.username?.substring(0, 2).toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-white">
                  {message.profiles?.username || 'User'}
                </span>
                <span className="text-xs text-slate-400">
                  {new Date(message.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="text-slate-300 break-words">{message.content}</div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4">
        <form onSubmit={sendMessage} className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={`Message #${channel?.name || 'channel'}`}
            className="flex-1 px-4 py-3 bg-slate-600 border border-slate-500 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={sending}
          />
          <button
            type="submit"
            disabled={!newMessage.trim() || sending}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
