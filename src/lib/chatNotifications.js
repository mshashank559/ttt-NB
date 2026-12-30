export const formatUnreadCount = (count) => {
  const value = Math.max(0, Number(count) || 0);
  return value > 9 ? '10+' : String(value);
};

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getMentionAliases = (user) => {
  if (!user) return [];
  const aliases = [
    user.name,
    user.codeName,
    user.email,
    user.id,
    user._id,
    user.empId,
    user.tttNbId,
  ];
  [user.name, user.codeName].forEach((value) => {
    const firstName = String(value || '').trim().split(/\s+/)[0];
    if (firstName) aliases.push(firstName);
  });
  return [...new Set(aliases.map(value => String(value || '').trim()).filter(Boolean))];
};

const normalizeMentionValue = (value) => String(value || '').trim().toLowerCase();

const getUserInitials = (user) => String(user?.name || user?.codeName || '')
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .map(part => part[0])
  .join('')
  .toLowerCase();

export const getMentionContext = (value, caret = String(value || '').length) => {
  const text = String(value || '');
  const position = Math.max(0, Math.min(Number(caret) || 0, text.length));
  const match = text.slice(0, position).match(/(^|\s)@([^\s@]*)$/);
  if (!match) return null;
  const query = match[2];
  return {
    start: position - query.length - 1,
    end: position,
    query,
  };
};

export const getMentionSuggestions = (users, currentUserId, query = '', options = {}) => {
  const normalizedQuery = normalizeMentionValue(query).replace(/^@/, '');
  const currentUserKey = normalizeMentionValue(currentUserId);
  const { isMasked, maskedLabel = 'Tech Engineer' } = options;
  return (users || [])
    .filter(user => {
      if (!user) return false;
      const userKeys = [user.id, user._id, user.email].map(normalizeMentionValue).filter(Boolean);
      return !userKeys.includes(currentUserKey);
    })
    .map(user => {
      const masked = typeof isMasked === 'function' && isMasked(user);
      const name = masked ? maskedLabel : String(user.name || user.codeName || '');
      const aliases = (masked
        ? [maskedLabel, 'tech support']
        : [
            name,
            user.codeName,
            getUserInitials(user),
            user.email,
            user.id,
            user._id,
            user.empId,
            user.tttNbId,
          ]
      ).map(normalizeMentionValue).filter(Boolean);
      const nameValue = normalizeMentionValue(name);
      let score = -1;
      if (!normalizedQuery) score = 0;
      else if (nameValue.startsWith(normalizedQuery)) score = 0;
      else if (aliases.some(alias => alias.startsWith(normalizedQuery))) score = 1;
      else if (aliases.some(alias => alias.includes(normalizedQuery))) score = 2;
      return { user, score, masked };
    })
    .filter(item => item.score >= 0)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      const aLabel = a.masked ? maskedLabel : String(a.user.name || '');
      const bLabel = b.masked ? maskedLabel : String(b.user.name || '');
      return aLabel.localeCompare(bLabel);
    })
    .slice(0, 8)
    .map(item => item.user);
};

export const getMentionInsertText = (user, options = {}) => {
  if (user?.isAllMembers) return '@all ';
  const { isMasked, maskedLabel = 'Tech Engineer' } = options;
  if (typeof isMasked === 'function' && isMasked(user)) {
    return `@${maskedLabel} `;
  }
  const name = String(user?.name || user?.codeName || '').trim();
  return name ? `@${name} ` : '';
};

export const insertMention = (value, context, user, options = {}) => {
  const text = String(value || '');
  const mention = getMentionInsertText(user, options);
  if (!context || !mention) return text;
  return `${text.slice(0, context.start)}${mention}${text.slice(context.end)}`;
};

export const isAllMembersMention = (message) => {
  const text = String(message?.text || '');
  return /(^|\s)@all(?=$|\s|[,.;:!?])/i.test(text);
};

export const isMessageMentioned = (message, user) => {
  const text = String(message?.text || '');
  if (!text || !user) return false;
  return getMentionAliases(user).some(alias => {
    const pattern = new RegExp(`@${escapeRegExp(alias)}(?=$|\\s|[,.;:!?])`, 'i');
    return pattern.test(text);
  });
};

export const getChatMessagePreview = (message) => {
  if (!message) return '';
  if (message.kind === 'file') {
    return message.fileName ? `Attachment: ${message.fileName}` : 'Attachment';
  }
  return String(message.text || '');
};
