import React from 'react';
import { WifiOff } from 'lucide-react';
import type { Language } from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  lang: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {lang === 'hi'
          ? 'ऑफ़लाइन मोड — आपका सेव किया गया स्टडी प्लान उपलब्ध है।'
          : 'Offline Mode — Your saved study plan & notes remain available.'}
      </span>
    </div>
  );
};
