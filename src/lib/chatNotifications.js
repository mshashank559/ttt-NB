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
