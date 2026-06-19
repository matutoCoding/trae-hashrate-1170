import { useStore } from '../store';
import { CheckCircle, XCircle, Info, X } from 'lucide-react';
import { cn } from '../lib/utils';

export function Notification() {
  const { notification, hideNotification } = useStore();

  if (!notification) return null;

  const icons = {
    success: CheckCircle,
    error: XCircle,
    info: Info,
  };

  const colors = {
    success: 'bg-green-50 border-green-200 text-green-800',
    error: 'bg-red-50 border-red-200 text-red-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
  };

  const iconColors = {
    success: 'text-green-500',
    error: 'text-red-500',
    info: 'text-blue-500',
  };

  const Icon = icons[notification.type];

  return (
    <div className="fixed top-4 right-4 z-50 animate-slide-in">
      <div
        className={cn(
          'flex items-center space-x-3 px-4 py-3 rounded-lg border shadow-lg',
          colors[notification.type]
        )}
      >
        <Icon className={cn('w-5 h-5', iconColors[notification.type])} />
        <span className="font-medium">{notification.message}</span>
        <button
          onClick={hideNotification}
          className="ml-2 hover:opacity-70 transition-opacity"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
