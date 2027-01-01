export function mergeNotifications(previous, incoming) {
  const byId = new Map(previous.map(row => [row.id, row]));
  for (const row of incoming) {
    if (!row.id || (!row.title && !row.body)) continue;
    const existing = byId.get(row.id);
    if (!existing) byId.set(row.id, {...row, read: !!row.read});
    else if (row.read && !existing.read) byId.set(row.id, {...existing, read:true});
  }
  return Array.from(byId.values()).sort((a,b) => b.time - a.time).slice(0,100);
}

export function parseInbox(response) {
  const data = response?.data ?? response;
  if (response?.success === false || !Array.isArray(data?.items)) throw new Error('Invalid inbox');
  const rows = data.items.filter(item => item?._id).map(item => ({
    id:String(item._id), title:item.title, body:item.body, read:!!item.read,
    time:Date.parse(item.createdAt) || 0,
  })).sort((a,b) => b.time - a.time);
  return {rows, unread:data.unreadCount ?? rows.filter(row => !row.read).length};
}

export async function updateInbox(api, action, id) {
  const path = '/notifications' + (id ? '/' + encodeURIComponent(id) : '');
  const result = action === 'delete'
    ? await api.delete(path)
    : await api.patch(path + (id ? '/read' : '/read-all'));
  if (result?.success === false) throw new Error('Notification update failed');
}
