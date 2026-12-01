import React, { useState } from 'react';
import { Bell, CheckCheck, AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { apiRequest, formatDateTime } from '../../lib/api';
import { NotificationRecord } from '../../types/admin';

interface NotificationsViewProps {
  notifications: NotificationRecord[];
  onRefresh: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onRefresh,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | 'critical'>('all');
  const [busy, setBusy] = useState(false);

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter === 'critical') return n.severity === 'critical' || n.severity === 'warning';
    return true;
  });

  const handleMarkRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    onRefresh();
  };

  const handleMarkAllRead = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const getIcon = (severity: NotificationRecord['severity']) => {
    if (severity === 'critical') return <XCircle className="w-4 h-4 text-rose-600 shrink-0" />;
    if (severity === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />;
    if (severity === 'success') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    return <Info className="w-4 h-4 text-[#9D174D] shrink-0" />;
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg p-1 gap-1">
          {[
            { key: 'all', label: `All (${notifications.length})` },
            { key: 'unread', label: `Unread (${notifications.filter((n) => !n.isRead).length})` },
            { key: 'critical', label: 'Alerts & Warnings' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key as typeof filter)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                filter === t.key ? 'bg-[#9D174D] text-white' : 'text-[#594364]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8DCF2] hover:border-[#9D174D] text-xs font-semibold text-[#3B0D44] cursor-pointer"
        >
          <CheckCheck className="w-4 h-4 text-[#9D174D]" />
          Mark All as Read
        </button>
      </div>

      <div className="bg-white rounded-xl border border-[#E8DCF2] divide-y divide-[#F3ECF8] overflow-hidden">
        {filtered.map((n) => (
          <div
            key={n.id}
            className={`px-5 py-4 flex items-start justify-between gap-4 transition ${
              n.isRead ? 'bg-white' : 'bg-[#FAF5FC]'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5">{getIcon(n.severity)}</div>
              <div className="text-xs">
                <p className="font-semibold text-[#26112C]">
                  {n.title}{' '}
                  {!n.isRead && (
                    <span className="ml-1.5 text-[10px] uppercase tracking-wider text-[#9D174D] font-bold">
                      New
                    </span>
                  )}
                </p>
                <p className="text-[#594364] mt-0.5 leading-relaxed">{n.message}</p>
                <p className="text-[11px] text-[#8C6D9B] mt-1 font-mono">
                  {formatDateTime(n.createdAt)}
                  {n.referenceId ? ` · Ref: ${n.referenceId}` : ''}
                </p>
              </div>
            </div>
            {!n.isRead && (
              <button
                type="button"
                onClick={() => handleMarkRead(n.id)}
                className="px-3 py-1 rounded-lg border border-[#E8DCF2] bg-white hover:border-[#9D174D] text-[11px] font-semibold text-[#3B0D44] shrink-0 cursor-pointer"
              >
                Mark Read
              </button>
            )}
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="p-12 text-center text-xs text-[#8C6D9B] space-y-2">
            <Bell className="w-6 h-6 mx-auto text-[#C9A24D]" />
            <p>All caught up—no notifications in this view.</p>
          </div>
        )}
      </div>
    </div>
  );
};
