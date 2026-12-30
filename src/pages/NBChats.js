import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  Search, Send, Paperclip, Smile, X, Check, CheckCheck, MessageSquare,
  Users, FileText, Download, Image as ImageIcon, Eye, Radio,
  Plus, Trash2, UserPlus, UserMinus, Camera,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getChatPeerLabel,
  getGroupMemberLabel,
  canMonitorAllChats,
  canManageGroups,
  isChatTechEngineerOnlyViewer,
  isTechSupportChatPeer,
  CHAT_TECH_ENGINEER_LABEL,
} from '../data/mockData';
import { DEFAULT_AVATAR } from '../data/avatars';
import MentionTextInput from '../components/MentionTextInput';
import { formatUnreadCount } from '../lib/chatNotifications';

const CHAT_ROLES = ['tse', 'tsm', 'marketing_sr', 'marketing_tl', 'management', 'upper_management', 'recruiter'];

const EMOJIS = [
  '😀', '😂', '😊', '😍', '😘', '😎', '🤔', '😴', '😢', '😡',
  '👍', '👎', '👏', '🙏', '💪', '🤝', '✌️', '🫶', '❤️', '🔥',
  '⭐', '🎉', '✅', '❌', '⚠️', '💯', '🚀', '📌', '📎', '⏰',
];

const ROLE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'marketing_sr', label: 'SR' },
  { id: 'tse', label: 'TSE' },
  { id: 'tsm', label: 'TSM' },
  { id: 'management', label: 'Management' },
];

const TEAM_FILTERS = [
  { id: 'all', label: 'All Teams' },
  { id: 'team-shivam', label: 'Team Shivam' },
  { id: 'team-mukesh', label: 'Team Mukesh' },
];

const formatChatTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const formatFileSize = (bytes) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fileIconFor = (name = '') => {
  const ext = name.split('.').pop()?.toLowerCase();
  if (['jpg', 'jpeg', 'png'].includes(ext)) return ImageIcon;
  return FileText;
};

const Avatar = ({ user, size = 'h-10 w-10', online, label }) => (
  <div className="relative shrink-0">
    <img
      src={user?.avatar || DEFAULT_AVATAR}
      alt={label || 'user'}
      className={`${size} rounded-full object-cover border border-slate-200 bg-slate-100`}
    />
    {online && (
      <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white" />
    )}
  </div>
);

const Receipt = ({ msg, currentUserId }) => {
  if (msg.senderId !== currentUserId) return null;
  const read = (msg.readBy || []).some(id => id !== currentUserId);
  return read
    ? <CheckCheck size={14} className="text-sky-500" />
    : <Check size={14} className="text-slate-400" />;
};

const MessageBubble = ({ msg, mine, senderLabel, showSender }) => {
  const isImage = msg.kind === 'file' && (msg.fileMime || '').startsWith('image/');
  const FileIcon = fileIconFor(msg.fileName);
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'} mb-2`}>
      <div className={`max-w-[75%] rounded-2xl px-3 py-2 shadow-sm ${
        mine ? 'bg-[#1416c1] text-white rounded-br-md' : 'bg-white text-slate-800 border border-slate-200 rounded-bl-md'
      }`}>
        {showSender && senderLabel && (
          <div className={`text-[10px] font-bold mb-0.5 ${mine ? 'text-blue-200' : 'text-[#1416c1]'}`}>
            {senderLabel}
          </div>
        )}
        {msg.kind === 'file' ? (
          <div className="space-y-1.5">
            {isImage ? (
              <a href={msg.filePath} target="_blank" rel="noreferrer">
                <img src={msg.filePath} alt={msg.fileName} className="max-h-56 rounded-lg object-cover" />
              </a>
            ) : (
              <a
                href={`${msg.filePath}?download=1&name=${encodeURIComponent(msg.fileName)}`}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium ${
                  mine ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileIcon size={18} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate max-w-[180px]">{msg.fileName}</span>
                  <span className={`block text-[10px] ${mine ? 'text-blue-200' : 'text-slate-400'}`}>
                    {formatFileSize(msg.fileSize)}
                  </span>
                </span>
                <Download size={14} className="shrink-0 opacity-70" />
              </a>
            )}
            {msg.text && <div className="text-sm whitespace-pre-wrap break-words">{msg.text}</div>}
          </div>
        ) : (
          <div className="text-sm whitespace-pre-wrap break-words">{msg.text}</div>
        )}
        <div className={`flex items-center gap-1 justify-end mt-1 ${mine ? 'text-blue-200' : 'text-slate-400'}`}>
          <span className="text-[10px]">{formatChatTime(msg.createdAt)}</span>
          <Receipt msg={msg} currentUserId={mine ? msg.senderId : ''} />
        </div>
      </div>
    </div>
  );
};

export default function NBChats() {
  const { users, currentUser } = useApp();
  const currentUserId = String(currentUser?.id || currentUser?.email || '');
  const currentUserRole = currentUser?.role || '';
  const canMonitor = canMonitorAllChats(currentUser);
  const canManage = canManageGroups(currentUser);

  const [tab, setTab] = useState('my');
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [selectedPeerId, setSelectedPeerId] = useState(null);
  const [selectedMonitorConv, setSelectedMonitorConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [monitorConvs, setMonitorConvs] = useState([]);
  const [presences, setPresences] = useState({});
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [groupMessages, setGroupMessages] = useState([]);
  const [groupDraft, setGroupDraft] = useState('');
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupMembers, setNewGroupMembers] = useState([]);
  const [newMemberId, setNewMemberId] = useState('');
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const fileInputRef = useRef(null);
  const groupPfpInputRef = useRef(null);
  const bottomRef = useRef(null);
  const typingSentRef = useRef(0);
  const handledDeepLinkRef = useRef('');

  const userById = useMemo(() => {
    const map = {};
    (users || []).forEach(u => { map[String(u.id)] = u; });
    return map;
  }, [users]);

  const peerLabel = useCallback((u) => getChatPeerLabel(currentUser, u), [currentUser]);
  const groupLabel = useCallback((u) => getGroupMemberLabel(currentUser, u), [currentUser]);

  const isOnline = useCallback((userId) => {
    const p = presences[String(userId)];
    if (!p) return false;
    return (Date.now() - new Date(p.lastSeen).getTime()) < 90000;
  }, [presences]);

  const isTyping = useCallback((userId, conversationId) => {
    const p = presences[String(userId)];
    if (!p || p.typingWith !== conversationId) return false;
    return (Date.now() - new Date(p.lastSeen).getTime()) < 15000;
  }, [presences]);

  // Presence heartbeat
  useEffect(() => {
    if (!currentUserId) return undefined;
    const beat = () => fetch('/api/chats/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUserId }),
    }).catch(() => {});
    beat();
    const t = setInterval(beat, 20000);
    return () => clearInterval(t);
  }, [currentUserId]);

  const refreshPresences = useCallback(() => {
    fetch('/api/chats/presence').then(r => r.json()).then(list => {
      const map = {};
      (list || []).forEach(p => { map[String(p.userId)] = p; });
      setPresences(map);
    }).catch(() => {});
  }, []);

  const refreshConversations = useCallback(() => {
    if (!currentUserId) return;
    fetch(`/api/chats/conversations?userId=${encodeURIComponent(currentUserId)}`)
      .then(r => r.json()).then(setConversations).catch(() => {});
  }, [currentUserId]);

  const refreshMonitorConversations = useCallback(() => {
    if (!canMonitor) return;
    fetch('/api/chats/monitor').then(r => r.json()).then(setMonitorConvs).catch(() => {});
  }, [canMonitor]);

  const refreshGroups = useCallback(() => {
    if (!currentUserId) return;
    fetch(`/api/chats/groups?userId=${encodeURIComponent(currentUserId)}&role=${encodeURIComponent(currentUserRole)}`)
      .then(r => r.json()).then(data => setGroups(Array.isArray(data) ? data : [])).catch(() => {});
  }, [currentUserId, currentUserRole]);

  const activeConversationId = useMemo(() => {
    if (tab === 'groups') return null;
    if (tab === 'monitor' && selectedMonitorConv) return selectedMonitorConv;
    if (selectedPeerId) return [currentUserId, String(selectedPeerId)].sort().join('__');
    return null;
  }, [tab, selectedMonitorConv, selectedPeerId, currentUserId]);

  const refreshMessages = useCallback(() => {
    if (!activeConversationId) return;
    const url = tab === 'monitor'
      ? `/api/chats/monitor/${encodeURIComponent(activeConversationId)}`
      : `/api/chats/messages?userId=${encodeURIComponent(currentUserId)}&with=${encodeURIComponent(selectedPeerId)}`;
    fetch(url).then(r => r.json()).then(data => setMessages(Array.isArray(data) ? data : [])).catch(() => {});
  }, [activeConversationId, tab, currentUserId, selectedPeerId]);

  const selectedGroup = useMemo(
    () => groups.find(g => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  const refreshGroupMessages = useCallback(() => {
    if (tab !== 'groups' || !selectedGroupId) return;
    fetch(`/api/chats/groups/${encodeURIComponent(selectedGroupId)}/messages?userId=${encodeURIComponent(currentUserId)}&role=${encodeURIComponent(currentUserRole)}`)
      .then(r => r.json()).then(data => setGroupMessages(Array.isArray(data) ? data : [])).catch(() => {});
  }, [tab, selectedGroupId, currentUserId, currentUserRole]);

  // Initial load + polling fallback
  useEffect(() => {
    refreshConversations();
    refreshPresences();
    refreshGroups();
    if (tab === 'monitor') refreshMonitorConversations();
    const t = setInterval(() => {
      refreshConversations();
      refreshPresences();
      refreshGroups();
      if (tab === 'monitor') refreshMonitorConversations();
      if (tab === 'groups') refreshGroupMessages();
      if (tab !== 'groups' && activeConversationId) refreshMessages();
    }, 15000);
    return () => clearInterval(t);
  }, [refreshConversations, refreshMonitorConversations, refreshPresences, refreshMessages, refreshGroups, refreshGroupMessages, tab, activeConversationId]);

  // Reuse the app-wide SSE stream and refresh only the affected data.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleRealtime = (event) => {
      const realtimeEvent = event?.detail;
      const type = realtimeEvent?.type;
      const payload = realtimeEvent?.payload || {};
      if (type === 'CHAT_PRESENCE') {
        refreshPresences();
        return;
      }
      if (type === 'CHAT_GROUPS') {
        refreshGroups();
        return;
      }
      if (type === 'CHAT_READ') {
        refreshConversations();
        if (payload.groupId) {
          refreshGroups();
          if (tab === 'groups' && String(payload.groupId) === String(selectedGroupId)) {
            refreshGroupMessages();
          }
        } else if (tab !== 'groups' && String(payload.conversationId) === String(activeConversationId)) {
          refreshMessages();
        }
        return;
      }
      if (type !== 'CHAT_MESSAGE') return;
      refreshConversations();
      if (payload.groupId) {
        refreshGroups();
        if (tab === 'groups' && String(payload.groupId) === String(selectedGroupId)) {
          refreshGroupMessages();
        }
        return;
      }
      if (tab === 'monitor') {
        refreshMonitorConversations();
        if (String(payload.conversationId) === String(activeConversationId)) refreshMessages();
      } else if (tab === 'my' && selectedPeerId) {
        const involvesPeer = [payload.senderId, payload.receiverId]
          .some(id => String(id) === String(selectedPeerId));
        if (involvesPeer) refreshMessages();
      }
    };
    window.addEventListener('ttt-chat-realtime', handleRealtime);
    return () => window.removeEventListener('ttt-chat-realtime', handleRealtime);
  }, [refreshConversations, refreshMonitorConversations, refreshPresences, refreshMessages, refreshGroups, refreshGroupMessages, tab, selectedGroupId, selectedPeerId, activeConversationId]);

  // Load messages + mark read on open
  useEffect(() => {
    if (!activeConversationId) { setMessages([]); return; }
    refreshMessages();
    if (tab === 'my' && selectedPeerId) {
      fetch('/api/chats/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUserId, typingWith: '' }),
      }).catch(() => {});
    }
  }, [activeConversationId, tab, selectedPeerId, currentUserId, refreshMessages, refreshConversations]);

  useEffect(() => {
    if (tab !== 'my' || !selectedPeerId || messages.length === 0) return;
    fetch('/api/chats/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUserId, with: String(selectedPeerId) }),
    }).then(refreshConversations).catch(() => {});
  }, [tab, selectedPeerId, messages.length, currentUserId, refreshConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, groupMessages.length, selectedPeerId, selectedMonitorConv, selectedGroupId]);

  // Contacts with filters
  const contacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (users || []).filter(u => {
      if (!u || String(u.id) === currentUserId) return false;
      if (!CHAT_ROLES.includes(u.role)) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (teamFilter !== 'all' && u.teamId !== teamFilter) return false;
      if (q) {
        const label = peerLabel(u).toLowerCase();
        const isMaskedTs = isChatTechEngineerOnlyViewer(currentUser) && isTechSupportChatPeer(u);
        const hay = isMaskedTs
          ? label
          : `${label} ${(u.name || '').toLowerCase()} ${(u.codeName || '').toLowerCase()} ${(u.email || '').toLowerCase()}`;
        if (!hay.includes(q)) return false;
      }
      return true;
    }).map(u => {
      const conv = conversations.find(c => String(c.otherUserId) === String(u.id));
      return { user: u, conv };
    }).sort((a, b) => {
      const ta = a.conv?.lastMessage?.createdAt || '';
      const tb = b.conv?.lastMessage?.createdAt || '';
      if (ta && tb) return new Date(tb) - new Date(ta);
      if (ta) return -1;
      if (tb) return 1;
      return peerLabel(a.user).localeCompare(peerLabel(b.user));
    });
  }, [users, currentUserId, search, teamFilter, roleFilter, conversations, peerLabel]);

  const selectedPeer = selectedPeerId ? userById[String(selectedPeerId)] : null;

  const openPeer = (u) => {
    setTab('my');
    setSelectedPeerId(String(u.id));
    setSelectedMonitorConv(null);
    setDraft('');
    setEmojiOpen(false);
  };

  const openMonitor = (conv) => {
    setSelectedMonitorConv(conv.conversationId);
    setSelectedPeerId(null);
    setDraft('');
  };

  const sendTyping = useCallback((typing) => {
    if (tab !== 'my' || !selectedPeerId) return;
    const now = Date.now();
    if (typing && now - typingSentRef.current < 2000) return;
    typingSentRef.current = now;
    fetch('/api/chats/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUserId,
        typingWith: typing ? [currentUserId, String(selectedPeerId)].sort().join('__') : '',
      }),
    }).catch(() => {});
  }, [tab, selectedPeerId, currentUserId]);

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || !selectedPeer) return;
    setDraft('');
    setEmojiOpen(false);
    sendTyping(false);
    try {
      const res = await fetch('/api/chats/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: currentUserId, receiverId: String(selectedPeer.id), text }),
      });
      if (!res.ok) throw new Error('send failed');
      refreshMessages();
      refreshConversations();
    } catch (e) {
      setDraft(text);
    }
  };

  const uploadFile = async (file) => {
    if (!file || !selectedPeer) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('senderId', currentUserId);
      form.append('receiverId', String(selectedPeer.id));
      const res = await fetch('/api/chats/upload', { method: 'POST', body: form });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Upload failed');
      }
      refreshMessages();
      refreshConversations();
    } catch (e) {
      alert(e.message || 'File upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const sharedFiles = useMemo(() => messages.filter(m => m.kind === 'file'), [messages]);

  // ---- Group chat actions ----
  const groupQuery = `userId=${encodeURIComponent(currentUserId)}&role=${encodeURIComponent(currentUserRole)}`;

  const openGroup = (g) => {
    setTab('groups');
    setSelectedGroupId(g.id);
    setSelectedPeerId(null);
    setSelectedMonitorConv(null);
    setGroupDraft('');
  };

  const groupDeepLink = searchParams.get('group');
  const peerDeepLink = searchParams.get('peer');
  const deepLinkKey = `${location.key}:${groupDeepLink || ''}:${peerDeepLink || ''}`;

  useEffect(() => {
    if (!groupDeepLink && !peerDeepLink) return;
    if (handledDeepLinkRef.current === deepLinkKey) return;
    if (groupDeepLink) {
      const group = groups.find(g => String(g.id) === String(groupDeepLink));
      if (!group) return;
      handledDeepLinkRef.current = deepLinkKey;
      setTab('groups');
      setSelectedGroupId(String(group.id));
      setSelectedPeerId(null);
      setSelectedMonitorConv(null);
      setGroupDraft('');
      return;
    }
    if (peerDeepLink) {
      const user = (users || []).find(u =>
        String(u.id || u._id || u.email) === String(peerDeepLink) || u.email === peerDeepLink
      );
      if (!user) return;
      handledDeepLinkRef.current = deepLinkKey;
      setTab('my');
      setSelectedPeerId(String(user.id));
      setSelectedMonitorConv(null);
      setDraft('');
      setEmojiOpen(false);
    }
  }, [deepLinkKey, groupDeepLink, peerDeepLink, groups, users]);

  useEffect(() => {
    if (tab !== 'groups' || !selectedGroupId) return;
    refreshGroupMessages();
    fetch(`/api/chats/groups/${encodeURIComponent(selectedGroupId)}/read?${groupQuery}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUserId }),
    }).then(refreshGroups).catch(() => {});
  }, [tab, selectedGroupId, currentUserId, groupQuery, refreshGroupMessages, refreshGroups]);

  const sendGroupMessage = async () => {
    const text = groupDraft.trim();
    if (!text || !selectedGroup) return;
    setGroupDraft('');
    try {
      const res = await fetch(`/api/chats/groups/${selectedGroup.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: currentUserId, text }),
      });
      if (!res.ok) throw new Error('send failed');
      refreshGroupMessages();
    } catch (e) {
      setGroupDraft(text);
    }
  };

  const toggleNewGroupMember = (id) => {
    setNewGroupMembers(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const createGroup = async () => {
    if (!newGroupName.trim()) return;
    try {
      const res = await fetch(`/api/chats/groups?${groupQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newGroupName.trim(), memberIds: newGroupMembers }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Create failed');
      setShowCreateGroup(false);
      setNewGroupName('');
      setNewGroupMembers([]);
      refreshGroups();
    } catch (e) {
      alert(e.message || 'Could not create group');
    }
  };

  const uploadGroupPfp = async (file) => {
    if (!file || !selectedGroup) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await fetch(`/api/chats/groups/${selectedGroup.id}/pfp?${groupQuery}`, { method: 'POST', body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Upload failed');
      refreshGroups();
    } catch (e) {
      alert(e.message || 'PFP upload failed');
    } finally {
      if (groupPfpInputRef.current) groupPfpInputRef.current.value = '';
    }
  };

  const addGroupMember = async () => {
    if (!newMemberId || !selectedGroup) return;
    const res = await fetch(`/api/chats/groups/${selectedGroup.id}/members?${groupQuery}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId: newMemberId }),
    });
    if (res.ok) {
      setNewMemberId('');
      refreshGroups();
    }
  };

  const removeGroupMember = async (memberId) => {
    if (!selectedGroup) return;
    const res = await fetch(`/api/chats/groups/${selectedGroup.id}/members/${encodeURIComponent(memberId)}?${groupQuery}`, { method: 'DELETE' });
    if (res.ok) refreshGroups();
  };

  const deleteGroup = async () => {
    if (!selectedGroup) return;
    if (!window.confirm(`Delete group "${selectedGroup.name}" and all its messages?`)) return;
    const res = await fetch(`/api/chats/groups/${selectedGroup.id}?${groupQuery}`, { method: 'DELETE' });
    if (res.ok) {
      setSelectedGroupId(null);
      setGroupMessages([]);
      refreshGroups();
    }
  };

  const renderConversationList = () => {
    if (tab === 'groups') {
      return (
        <div className="flex-1 overflow-y-auto">
          {canManage && (
            <div className="p-2 border-b border-slate-100">
              <button
                onClick={() => setShowCreateGroup(true)}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1416c1] text-white text-xs font-bold hover:bg-blue-800"
              >
                <Plus size={14} /> Create Group
              </button>
            </div>
          )}
          {groups.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-400 italic">No groups yet.</div>
          )}
          {groups.map(g => (
            <button
              key={g.id}
              onClick={() => openGroup(g)}
              className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 border-b border-slate-100 hover:bg-slate-50 ${
                selectedGroupId === g.id ? 'bg-blue-50' : 'bg-white'
              }`}
            >
              {g.pfpPath ? (
                <img src={g.pfpPath} alt={g.name} className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0" />
              ) : (
                <div className="h-9 w-9 rounded-full bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center shrink-0">
                  <Users size={15} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 truncate">{g.name}</div>
                <div className="text-[11px] text-slate-500">{g.memberCount} members</div>
              </div>
              {Number(g.unreadCount) > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                  {formatUnreadCount(g.unreadCount)}
                </span>
              )}
            </button>
          ))}
        </div>
      );
    }
    if (tab === 'monitor') {
      return (
        <div className="flex-1 overflow-y-auto">
          {monitorConvs.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-400 italic">No chats yet.</div>
          )}
          {monitorConvs.map(conv => {
            const [a, b] = conv.participants;
            const labelA = peerLabel(userById[a] || { name: a });
            const labelB = peerLabel(userById[b] || { name: b });
            const last = conv.lastMessage;
            return (
              <button
                key={conv.conversationId}
                onClick={() => openMonitor(conv)}
                className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 border-b border-slate-100 hover:bg-slate-50 ${
                  selectedMonitorConv === conv.conversationId ? 'bg-blue-50' : 'bg-white'
                }`}
              >
                <div className="h-9 w-9 rounded-full bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center shrink-0">
                  <Radio size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 truncate">{labelA} ↔ {labelB}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {last.kind === 'file' ? `📎 ${last.fileName}` : last.text}
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">{formatChatTime(last.createdAt)}</span>
              </button>
            );
          })}
        </div>
      );
    }
    return (
      <div className="flex-1 overflow-y-auto">
        {contacts.length === 0 && (
          <div className="p-6 text-center text-xs text-slate-400 italic">No contacts found.</div>
        )}
        {contacts.map(({ user, conv }) => {
          const last = conv?.lastMessage;
          const unread = conv?.unreadCount || 0;
          return (
            <button
              key={user.id}
              onClick={() => openPeer(user)}
              className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 border-b border-slate-100 hover:bg-slate-50 ${
                selectedPeerId === String(user.id) ? 'bg-blue-50' : 'bg-white'
              }`}
            >
              <Avatar user={user} label={peerLabel(user)} online={isOnline(user.id)} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{peerLabel(user)}</span>
                  {last && <span className="text-[10px] text-slate-400 shrink-0">{formatChatTime(last.createdAt)}</span>}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-[11px] text-slate-500 truncate">
                    {last ? (last.kind === 'file' ? `📎 ${last.fileName}` : last.text) : 'Start a conversation'}
                  </span>
                  {unread > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {formatUnreadCount(unread)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col h-[calc(100vh-170px)] min-h-[520px]">
      <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquare size={20} className="text-[#1416c1]" /> NBChats
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">Internal live chat — messages, files & emojis</p>
        </div>
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
          <button
            onClick={() => { setTab('my'); setSelectedMonitorConv(null); }}
            className={`px-3 py-1.5 rounded-md ${tab === 'my' ? 'bg-[#1416c1] text-white' : 'text-slate-600'}`}
          >
            My Chats
          </button>
          <button
            onClick={() => { setTab('groups'); setSelectedPeerId(null); setSelectedMonitorConv(null); }}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1 ${tab === 'groups' ? 'bg-[#1416c1] text-white' : 'text-slate-600'}`}
          >
            <Users size={13} /> Groups
          </button>
          {canMonitor && (
            <button
              onClick={() => { setTab('monitor'); setSelectedPeerId(null); }}
              className={`px-3 py-1.5 rounded-md flex items-center gap-1 ${tab === 'monitor' ? 'bg-[#1416c1] text-white' : 'text-slate-600'}`}
            >
              <Eye size={13} /> All Chats Live
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[300px_1fr_260px] gap-4">
        {/* Left: contacts / monitor list */}
        <div className="bg-white border border-slate-200 rounded-2xl flex flex-col min-h-0 overflow-hidden">
          <div className="p-3 border-b border-slate-200 space-y-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search name, code..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#1416c1]"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={teamFilter}
                onChange={e => setTeamFilter(e.target.value)}
                className="flex-1 text-[11px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-700"
              >
                {TEAM_FILTERS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <select
                value={roleFilter}
                onChange={e => setRoleFilter(e.target.value)}
                className="flex-1 text-[11px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-700"
              >
                {ROLE_FILTERS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>
          </div>
          {renderConversationList()}
        </div>

        {/* Center: chat window */}
        <div className="bg-slate-100 border border-slate-200 rounded-2xl flex flex-col min-h-0 overflow-hidden">
          {tab === 'groups' && selectedGroup ? (
            <>
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center gap-3">
                {selectedGroup.pfpPath ? (
                  <img src={selectedGroup.pfpPath} alt={selectedGroup.name} className="h-10 w-10 rounded-full object-cover border border-slate-200" />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center">
                    <Users size={17} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">{selectedGroup.name}</div>
                  <div className="text-[11px] text-slate-500">Group · {selectedGroup.memberCount} members</div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {groupMessages.length === 0 && (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                    No messages yet — start the group chat!
                  </div>
                )}
                {groupMessages.map(m => {
                  const mine = String(m.senderId) === currentUserId;
                  const sender = userById[String(m.senderId)];
                  return (
                    <MessageBubble
                      key={m.id}
                      msg={m}
                      mine={mine}
                      showSender
                      senderLabel={sender
                        ? groupLabel(sender)
                        : (isChatTechEngineerOnlyViewer(currentUser) ? CHAT_TECH_ENGINEER_LABEL : String(m.senderId))}
                    />
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <div className="p-3 bg-white border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <MentionTextInput
                    value={groupDraft}
                    onChange={setGroupDraft}
                    onSend={sendGroupMessage}
                    onBlur={() => {}}
                    users={users}
                    currentUserId={currentUserId}
                    viewer={currentUser}
                    allowAll
                    placeholder="Message group..."
                  />
                  <button
                    onClick={sendGroupMessage}
                    disabled={!groupDraft.trim()}
                    className="h-10 w-10 rounded-full bg-[#1416c1] text-white flex items-center justify-center hover:bg-blue-800 disabled:opacity-40"
                    title="Send"
                  >
                    <Send size={17} />
                  </button>
                </div>
              </div>
            </>
          ) : activeConversationId ? (
            <>
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center gap-3">
                {tab === 'my' && selectedPeer ? (
                  <>
                    <Avatar user={selectedPeer} label={peerLabel(selectedPeer)} online={isOnline(selectedPeer.id)} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{peerLabel(selectedPeer)}</div>
                      <div className="text-[11px] text-slate-500">
                        {isTyping(selectedPeer.id, activeConversationId)
                          ? <span className="text-[#1416c1] font-semibold">typing...</span>
                          : isOnline(selectedPeer.id) ? 'Online' : 'Offline'}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="h-10 w-10 rounded-full bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center">
                      <Eye size={17} />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">Live Monitor</div>
                      <div className="text-[11px] text-slate-500">Read-only view of all user chats</div>
                    </div>
                  </>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {messages.length === 0 && (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                    No messages yet — say hello!
                  </div>
                )}
                {messages.map(m => {
                  const mine = String(m.senderId) === currentUserId;
                  const sender = userById[String(m.senderId)];
                  return (
                    <MessageBubble
                      key={m.id}
                      msg={m}
                      mine={mine}
                      showSender={tab === 'monitor'}
                      senderLabel={sender
                        ? peerLabel(sender)
                        : (isChatTechEngineerOnlyViewer(currentUser) ? CHAT_TECH_ENGINEER_LABEL : String(m.senderId))}
                    />
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {tab === 'my' && selectedPeer ? (
                <div className="p-3 bg-white border-t border-slate-200">
                  {emojiOpen && (
                    <div className="mb-2 grid grid-cols-10 gap-1 p-2 rounded-xl border border-slate-200 bg-slate-50">
                      {EMOJIS.map(e => (
                        <button
                          key={e}
                          onClick={() => setDraft(d => d + e)}
                          className="text-lg hover:bg-white rounded p-0.5"
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt"
                      onChange={e => uploadFile(e.target.files?.[0])}
                    />
                    <button
                      onClick={() => setEmojiOpen(o => !o)}
                      className={`p-2 rounded-full ${emojiOpen ? 'bg-blue-100 text-[#1416c1]' : 'text-slate-500 hover:bg-slate-100'}`}
                      title="Emoji"
                    >
                      <Smile size={18} />
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="p-2 rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                      title="Attach file (JPG, PNG, PDF, Word, Excel, PPT)"
                    >
                      <Paperclip size={18} className={uploading ? 'animate-pulse' : ''} />
                    </button>
                    <MentionTextInput
                      value={draft}
                      onChange={nextValue => { setDraft(nextValue); sendTyping(true); }}
                      onSend={sendMessage}
                      onBlur={() => sendTyping(false)}
                      users={users}
                      currentUserId={currentUserId}
                      viewer={currentUser}
                      placeholder="Type a message..."
                    />
                    <button
                      onClick={sendMessage}
                      disabled={!draft.trim()}
                      className="h-10 w-10 rounded-full bg-[#1416c1] text-white flex items-center justify-center hover:bg-blue-800 disabled:opacity-40"
                      title="Send"
                    >
                      <Send size={17} />
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1.5 px-1">
                    Allowed: JPG, PNG, PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT · Max 10MB · No video
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-white border-t border-slate-200 text-center text-[11px] text-slate-400">
                  Monitoring mode — read only
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Users size={36} strokeWidth={1.2} />
              <div className="text-sm font-semibold">Select a chat to start messaging</div>
              <div className="text-xs">Use search & filters to find a team member</div>
            </div>
          )}
        </div>

        {/* Right: info panel */}
        <div className="hidden lg:flex bg-white border border-slate-200 rounded-2xl flex-col min-h-0 overflow-hidden">
          {tab === 'my' && selectedPeer ? (
            <>
              <div className="p-4 border-b border-slate-200 flex flex-col items-center text-center">
                <Avatar user={selectedPeer} label={peerLabel(selectedPeer)} size="h-16 w-16" online={isOnline(selectedPeer.id)} />
                <div className="mt-2 text-sm font-bold text-slate-900">{peerLabel(selectedPeer)}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {isChatTechEngineerOnlyViewer(currentUser) && isTechSupportChatPeer(selectedPeer)
                    ? CHAT_TECH_ENGINEER_LABEL
                    : selectedPeer.role?.toUpperCase()} · {isOnline(selectedPeer.id) ? 'Online' : 'Offline'}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Shared Files</div>
                {sharedFiles.length === 0 && (
                  <div className="text-[11px] text-slate-400 italic">No files shared yet.</div>
                )}
                <div className="space-y-2">
                  {sharedFiles.map(f => {
                    const Icon = fileIconFor(f.fileName);
                    return (
                      <a
                        key={f.id}
                        href={`${f.filePath}?download=1&name=${encodeURIComponent(f.fileName)}`}
                        className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
                      >
                        <Icon size={16} className="text-[#1416c1] shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-medium text-slate-700 truncate">{f.fileName}</span>
                          <span className="block text-[10px] text-slate-400">{formatFileSize(f.fileSize)}</span>
                        </span>
                        <Download size={13} className="text-slate-400 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              </div>
            </>
          ) : tab === 'groups' && selectedGroup ? (
            <>
              <div className="p-4 border-b border-slate-200 flex flex-col items-center text-center">
                <div className="relative">
                  {selectedGroup.pfpPath ? (
                    <img src={selectedGroup.pfpPath} alt={selectedGroup.name} className="h-16 w-16 rounded-full object-cover border border-slate-200" />
                  ) : (
                    <div className="h-16 w-16 rounded-full bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center">
                      <Users size={24} />
                    </div>
                  )}
                  {canManage && (
                    <>
                      <input
                        ref={groupPfpInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png"
                        className="hidden"
                        onChange={e => uploadGroupPfp(e.target.files?.[0])}
                      />
                      <button
                        onClick={() => groupPfpInputRef.current?.click()}
                        className="absolute bottom-0 right-0 h-6 w-6 rounded-full bg-[#1416c1] text-white flex items-center justify-center hover:bg-blue-800"
                        title="Set group PFP (JPG/PNG)"
                      >
                        <Camera size={12} />
                      </button>
                    </>
                  )}
                </div>
                <div className="mt-2 text-sm font-bold text-slate-900">{selectedGroup.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{selectedGroup.memberCount} members</div>
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Members</div>
                <div className="space-y-2">
                  {selectedGroup.members.map(mid => {
                    const m = userById[String(mid)];
                    return (
                      <div key={mid} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200">
                        <Avatar user={m || { name: mid }} label={m ? groupLabel(m) : 'Member'} size="h-8 w-8" />
                        <span className="min-w-0 flex-1 text-[11px] font-medium text-slate-700 truncate">
                          {m ? groupLabel(m) : (isChatTechEngineerOnlyViewer(currentUser) ? CHAT_TECH_ENGINEER_LABEL : mid)}
                        </span>
                        {canManage && (
                          <button
                            onClick={() => removeGroupMember(mid)}
                            className="text-slate-400 hover:text-red-500 shrink-0"
                            title="Remove member"
                          >
                            <UserMinus size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {canManage && (
                  <div className="mt-3 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Add Member</div>
                    <div className="flex gap-2">
                      <select
                        value={newMemberId}
                        onChange={e => setNewMemberId(e.target.value)}
                        className="flex-1 text-[11px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-700"
                      >
                        <option value="">Select user...</option>
                        {(users || [])
                          .filter(u => u && !selectedGroup.members.map(String).includes(String(u.id)) && CHAT_ROLES.includes(u.role))
                          .map(u => (
                            <option key={u.id} value={u.id}>{groupLabel(u)}</option>
                          ))}
                      </select>
                      <button
                        onClick={addGroupMember}
                        disabled={!newMemberId}
                        className="px-2.5 rounded-lg bg-[#1416c1] text-white hover:bg-blue-800 disabled:opacity-40"
                        title="Add member"
                      >
                        <UserPlus size={14} />
                      </button>
                    </div>
                    <button
                      onClick={deleteGroup}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50"
                    >
                      <Trash2 size={13} /> Delete Group
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-4 text-xs text-slate-400 italic">
              {tab === 'monitor' ? 'Select a live conversation to monitor.' : tab === 'groups' ? 'Select a group to view details.' : 'Select a contact to view details.'}
            </div>
          )}
        </div>
      </div>
      {showCreateGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-extrabold text-slate-900">Create Group</h2>
              <button onClick={() => setShowCreateGroup(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>
            <input
              value={newGroupName}
              onChange={e => setNewGroupName(e.target.value)}
              placeholder="Group name"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mb-3 focus:outline-none focus:border-[#1416c1]"
            />
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Members</div>
            <div className="max-h-56 overflow-y-auto space-y-1 mb-4 border border-slate-200 rounded-lg p-2">
              {(users || [])
                .filter(u => u && String(u.id) !== currentUserId && CHAT_ROLES.includes(u.role))
                .map(u => (
                  <label key={u.id} className="flex items-center gap-2 p-1.5 rounded hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newGroupMembers.includes(String(u.id))}
                      onChange={() => toggleNewGroupMember(String(u.id))}
                      className="accent-[#1416c1]"
                    />
                    <span className="text-xs text-slate-700 truncate">{groupLabel(u)}</span>
                  </label>
                ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowCreateGroup(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={createGroup}
                disabled={!newGroupName.trim()}
                className="px-4 py-2 text-xs font-bold bg-[#1416c1] text-white rounded-lg hover:bg-blue-800 disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
