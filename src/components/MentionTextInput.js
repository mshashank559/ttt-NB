import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Users } from 'lucide-react';
import { DEFAULT_AVATAR } from '../data/avatars';
import {
  CHAT_TECH_ENGINEER_LABEL,
  isChatTechEngineerOnlyViewer,
  isTechSupportChatPeer,
} from '../data/mockData';
import {
  getMentionContext,
  getMentionInsertText,
  getMentionSuggestions,
  insertMention,
} from '../lib/chatNotifications';

const ALL_MEMBERS_OPTION = {
  id: '__all_members__',
  name: 'All members',
  isAllMembers: true,
};

export default function MentionTextInput({
  value,
  onChange,
  onSend,
  onBlur,
  users = [],
  currentUserId,
  viewer = null,
  allowAll = false,
  placeholder,
  className = '',
}) {
  const inputRef = useRef(null);
  const [context, setContext] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const maskTsUsers = isChatTechEngineerOnlyViewer(viewer);
  const mentionOptions = useMemo(() => ({
    isMasked: (u) => maskTsUsers && isTechSupportChatPeer(u),
    maskedLabel: CHAT_TECH_ENGINEER_LABEL,
  }), [maskTsUsers]);
  const suggestions = useMemo(() => {
    if (!context) return [];
    const people = getMentionSuggestions(users, currentUserId, context.query, mentionOptions);
    if (!allowAll) return people;
    const query = context.query.trim().toLowerCase();
    const showAll = !query || 'all'.startsWith(query) || 'all members'.includes(query);
    return showAll ? [ALL_MEMBERS_OPTION, ...people] : people;
  }, [context, users, currentUserId, allowAll, mentionOptions]);

  useEffect(() => {
    setActiveIndex(0);
  }, [context?.start, context?.query]);

  useEffect(() => {
    if (!value) setContext(null);
  }, [value]);

  const updateContext = (nextValue, caret) => {
    setContext(getMentionContext(nextValue, caret));
  };

  const chooseUser = (user) => {
    if (!context || !user) return;
    const mentionText = getMentionInsertText(user, mentionOptions);
    const nextValue = insertMention(value, context, user, mentionOptions);
    const caret = context.start + mentionText.length;
    onChange(nextValue);
    setContext(null);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(caret, caret);
    });
  };

  const handleKeyDown = (event) => {
    if (context && suggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex(index => (index + 1) % suggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex(index => (index - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        chooseUser(suggestions[activeIndex] || suggestions[0]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setContext(null);
        return;
      }
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      onSend?.();
    }
  };

  return (
    <div className="relative flex-1 min-w-0">
      <input
        ref={inputRef}
        value={value}
        onChange={event => {
          const nextValue = event.target.value;
          onChange(nextValue);
          updateContext(nextValue, event.target.selectionStart);
        }}
        onClick={event => updateContext(value, event.currentTarget.selectionStart)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setContext(null);
          onBlur?.();
        }}
        placeholder={placeholder}
        className={`w-full px-3 py-2.5 text-sm rounded-full border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#1416c1] ${className}`}
      />
      {context && (
        <div className="absolute bottom-full left-0 mb-2 w-72 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl z-50">
          <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
            People
          </div>
          {suggestions.length === 0 ? (
            <div className="px-3 py-3 text-xs text-slate-400">No matching people</div>
          ) : suggestions.map((user, index) => (
            <button
              key={String(user.id || user._id || user.email)}
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => chooseUser(user)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 ${index === activeIndex ? 'bg-blue-50' : ''}`}
            >
              {user.isAllMembers ? (
                <div className="h-8 w-8 rounded-full bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center shrink-0">
                  <Users size={15} />
                </div>
              ) : (
                <img
                  src={user.avatar || DEFAULT_AVATAR}
                  alt=""
                  className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-slate-800 truncate">
                  {user.isAllMembers
                    ? user.name
                    : (mentionOptions.isMasked(user) ? CHAT_TECH_ENGINEER_LABEL : (user.name || user.codeName || 'User'))}
                </span>
                <span className="block text-[10px] text-slate-400 truncate">
                  {user.isAllMembers
                    ? 'Notify everyone in this group'
                    : (mentionOptions.isMasked(user) ? 'Tech Support' : (user.email || user.codeName || user.role || ''))}
                </span>
              </span>
              {user.codeName && !user.isAllMembers && !mentionOptions.isMasked(user) && (
                <span className="text-[10px] text-slate-400 shrink-0">{user.codeName}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
