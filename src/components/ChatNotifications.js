import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Volume2, VolumeX, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { getChatPeerLabel, getGroupMemberLabel } from '../data/mockData';
import { DEFAULT_AVATAR } from '../data/avatars';
import {
  formatUnreadCount,
  getChatMessagePreview,
  isAllMembersMention,
  isMessageMentioned,
} from '../lib/chatNotifications';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

let sharedAudioContext = null;

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioContext) sharedAudioContext = new AudioContextClass();
  return sharedAudioContext;
};

const playChatChime = () => {
  try {
    const context = getAudioContext();
    if (!context || context.state === 'closed') return;
    if (context.state === 'suspended') {
      context.resume().then(playChatChime).catch(() => {});
      return;
    }
    const start = context.currentTime;
    [659.25, 987.77].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const noteStart = start + index * 0.12;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, noteStart);
      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.12, noteStart + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(noteStart);
      oscillator.stop(noteStart + 0.22);
    });
  } catch (error) {
    // Audio can be unavailable until the browser receives a user interaction.
  }
};

const messageTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
};

const ChatNotificationCard = ({ item, onOpen, onClose }) => (
  <div className="w-[356px] max-w-[calc(100vw-32px)] rounded-2xl border border-white/10 bg-[#111A2E] text-slate-100 shadow-2xl overflow-hidden">
    <div className="flex items-start gap-3 p-3.5">
      <img
        src={item.senderAvatar || DEFAULT_AVATAR}
        alt={item.senderName || 'Sender'}
        className="h-10 w-10 rounded-full object-cover border border-white/20 bg-white shrink-0"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{item.senderName || item.title}</div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {item.groupId ? (item.groupName || item.title) : 'Personal message'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X size={14} />
          </button>
        </div>
        <div className="text-xs text-slate-300 mt-2 line-clamp-2 whitespace-pre-wrap break-words">
          {item.preview}
        </div>
        <div className="flex items-center justify-between gap-2 mt-2.5">
          <span className="text-[10px] text-slate-500">{messageTime(item.createdAt)}</span>
          <div className="flex items-center gap-2">
            {item.mention && (
              <span className="text-[10px] font-bold text-blue-300">
                {item.allMembers ? 'All members' : 'Mention'}
              </span>
            )}
            <button
              type="button"
              onClick={onOpen}
              className="px-2.5 py-1 rounded-lg bg-[#1416c1] text-white text-[11px] font-bold hover:bg-blue-800"
            >
              Open
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export default function ChatNotifications() {
  const { currentUser, users } = useApp();
  const navigate = useNavigate();
  const currentUserId = String(currentUser?.id || currentUser?._id || currentUser?.email || '');
  const [conversations, setConversations] = useState([]);
  const [groups, setGroups] = useState([]);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('ttt_chat_sound') !== 'off';
  });
  const initializedRef = useRef(false);
  const seenRef = useRef(new Set());
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);

  const userById = useMemo(() => {
    const map = {};
    (users || []).forEach(user => {
      map[String(user.id || user._id)] = user;
    });
    return map;
  }, [users]);

  const isGroupMember = useCallback((group) => {
    return (group?.members || []).map(String).includes(currentUserId);
  }, [currentUserId]);

  const openItem = useCallback((item) => {
    setOpen(false);
    navigate(item.target);
  }, [navigate]);

  const showNotification = useCallback((item) => {
    toast.custom(
      (id) => (
        <ChatNotificationCard
          item={item}
          onOpen={() => {
            toast.dismiss(id);
            openItem(item);
          }}
          onClose={() => toast.dismiss(id)}
        />
      ),
      {
        id: `chat-${item.key}`,
        duration: 6000,
        position: 'top-right',
        unstyled: true,
        closeButton: false,
      }
    );
  }, [openItem]);

  const loadInbox = useCallback(async () => {
    if (!currentUserId || loadingRef.current) return;
    loadingRef.current = true;
    try {
      const role = currentUser?.role || '';
      const [conversationResponse, groupResponse] = await Promise.all([
        fetch(`/api/chats/conversations?userId=${encodeURIComponent(currentUserId)}`),
        fetch(`/api/chats/groups?userId=${encodeURIComponent(currentUserId)}&role=${encodeURIComponent(role)}`),
      ]);
      const nextConversations = conversationResponse.ok ? await conversationResponse.json() : [];
      const nextGroups = groupResponse.ok ? await groupResponse.json() : [];
      if (!mountedRef.current) return;
      setConversations(Array.isArray(nextConversations) ? nextConversations : []);
      setGroups(Array.isArray(nextGroups) ? nextGroups : []);

      const incoming = [];
      const addMessage = (message, details) => {
        if (!message?.id || String(message.senderId) === currentUserId) return;
        const key = `${details.groupId || 'direct'}:${message.id}`;
        incoming.push({
          key,
          id: message.id,
          groupId: details.groupId || '',
          target: details.target,
          title: details.title,
          subtitle: details.subtitle,
          senderName: details.senderName || details.title,
          senderAvatar: details.senderAvatar || '',
          groupName: details.groupName || '',
          allMembers: Boolean(details.allMembersMention),
          preview: getChatMessagePreview(message),
          createdAt: message.createdAt,
          mention: Boolean(details.mention),
        });
      };

      (Array.isArray(nextConversations) ? nextConversations : []).forEach(conversation => {
        const messages = conversation.recentMessages?.length
          ? conversation.recentMessages
          : conversation.lastMessage ? [conversation.lastMessage] : [];
        messages.forEach(message => {
          const sender = userById[String(message.senderId)]
            || userById[String(conversation.otherUserId)]
            || { id: message.senderId || conversation.otherUserId };
          const senderName = getChatPeerLabel(currentUser, sender);
          addMessage(message, {
            target: `/chats?peer=${encodeURIComponent(conversation.otherUserId)}`,
            title: senderName,
            subtitle: 'New personal message',
            senderName,
            senderAvatar: sender.avatar,
          });
        });
      });

      (Array.isArray(nextGroups) ? nextGroups : []).filter(isGroupMember).forEach(group => {
        const messages = group.recentMessages?.length
          ? group.recentMessages
          : group.lastMessage ? [group.lastMessage] : [];
        messages.forEach(message => {
          const sender = userById[String(message.senderId)] || { id: message.senderId };
          const allMembersMention = isAllMembersMention(message);
          const mention = allMembersMention || isMessageMentioned(message, currentUser);
          addMessage(message, {
            groupId: group.id,
            target: `/chats?group=${encodeURIComponent(group.id)}`,
            title: allMembersMention
              ? `All members mentioned in ${group.name}`
              : mention ? `Mention in ${group.name}` : group.name,
            subtitle: getGroupMemberLabel(currentUser, sender),
            senderName: getGroupMemberLabel(currentUser, sender),
            senderAvatar: sender.avatar,
            groupName: group.name,
            allMembersMention,
            mention,
          });
        });
      });

      const uniqueIncoming = [...new Map(incoming.map(item => [item.key, item])).values()]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      const fresh = initializedRef.current
        ? uniqueIncoming.filter(item => !seenRef.current.has(item.key))
        : [];
      uniqueIncoming.forEach(item => seenRef.current.add(item.key));
      initializedRef.current = true;

      setItems(previous => {
        const merged = new Map(previous.map(item => [item.key, item]));
        uniqueIncoming.forEach(item => merged.set(item.key, item));
        return [...merged.values()]
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
          .slice(0, 30);
      });

      if (fresh.length) {
        fresh.slice().reverse().forEach(showNotification);
        if (soundEnabled) playChatChime();
      }
    } catch (error) {
      // Keep the previous inbox when the backend is temporarily unavailable.
    } finally {
      loadingRef.current = false;
    }
  }, [currentUserId, currentUser, userById, isGroupMember, showNotification, soundEnabled]);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    initializedRef.current = false;
    seenRef.current = new Set();
    setItems([]);
    setConversations([]);
    setGroups([]);
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) return undefined;
    loadInbox();
    const interval = setInterval(loadInbox, 10000);
    const handleRealtime = (event) => {
      const type = event?.detail?.type;
      if (['CHAT_MESSAGE', 'CHAT_GROUPS', 'CHAT_READ'].includes(type)) loadInbox();
    };
    const handleFocus = () => loadInbox();
    window.addEventListener('ttt-chat-realtime', handleRealtime);
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('ttt-chat-realtime', handleRealtime);
      window.removeEventListener('focus', handleFocus);
    };
  }, [currentUserId, loadInbox]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const unlockAudio = () => {
      const context = getAudioContext();
      if (context?.state === 'suspended') context.resume().catch(() => {});
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const directUnread = conversations.reduce((total, conversation) => total + (Number(conversation.unreadCount) || 0), 0);
  const groupUnread = groups.filter(isGroupMember).reduce((total, group) => total + (Number(group.unreadCount) || 0), 0);
  const totalUnread = directUnread + groupUnread;

  const toggleSound = () => {
    setSoundEnabled(previous => {
      const next = !previous;
      try { localStorage.setItem('ttt_chat_sound', next ? 'on' : 'off'); } catch (error) {}
      return next;
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="chat-notifications-bell"
          title="Chat notifications"
          className="relative h-9 w-9 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-[#131D33] hover:bg-slate-200/70 dark:hover:bg-[#182645] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shadow-xs shrink-0"
        >
          <MessageSquare size={16} />
          {totalUnread > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {formatUnreadCount(totalUnread)}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0 bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-white/15 shadow-xl text-slate-800 dark:text-slate-100 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between p-3.5 border-b border-slate-100 dark:border-white/10">
          <div>
            <div className="font-bold text-sm text-slate-900 dark:text-white">Chat notifications</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{totalUnread > 0 ? `${formatUnreadCount(totalUnread)} unread messages` : 'You are all caught up'}</div>
          </div>
          <button
            type="button"
            onClick={toggleSound}
            title={soundEnabled ? 'Mute chat sounds' : 'Enable chat sounds'}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
        <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">No chat messages yet.</div>
          ) : items.map(item => (
            <button
              key={item.key}
              type="button"
              title={item.preview}
              onClick={() => openItem(item)}
              className={`w-full text-left px-3.5 py-3 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors ${item.mention ? 'bg-blue-50/60 dark:bg-blue-500/10' : ''}`}
            >
              <div className="flex items-start gap-2.5">
                <img
                  src={item.senderAvatar || DEFAULT_AVATAR}
                  alt={item.senderName || 'Sender'}
                  className="mt-0.5 h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-white/15 bg-white shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.senderName || item.title}</div>
                    <span className="text-[10px] text-slate-400 shrink-0">{messageTime(item.createdAt)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{item.groupId ? (item.groupName || item.title) : 'Personal message'}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 whitespace-pre-wrap break-words">{item.preview}</div>
                  {item.mention && <div className="text-[10px] font-bold text-[#1416c1] dark:text-blue-300 mt-1">{item.allMembers ? 'All members' : 'Mention'}</div>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
