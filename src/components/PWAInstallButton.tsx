import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#DFE6E3] bg-white text-[#0F1F1B] hover:bg-[#EEF2F0] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'w-full min-h-[44px] px-4 text-sm font-medium'
        }`}
      >
        <Download className="w-4 h-4 text-[#0F4C45]" aria-hidden="true" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#DFE6E3] bg-white text-[#0F1F1B] hover:bg-[#EEF2F0] transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'w-full min-h-[44px] px-4 text-sm font-medium'
          }`}
        >
          <Download className="w-4 h-4 text-[#0F4C45]" aria-hidden="true" />
          Install App
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F1F1B]/45 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#DFE6E3] p-6">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-base font-semibold text-[#0F1F1B]">Install HealthPulse on iOS</h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-[#4D5E59] hover:bg-[#EEF2F0]"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-[#4D5E59] leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                <br />
                2. Select <strong>Add to Home Screen</strong> to enable quick launch and offline access.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-[#0F1F1B] px-3.5 py-2 text-xs font-medium text-white shadow-sm"
    >
      <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Offline mode — showing saved HealthPulse records</span>
    </div>
  );
};
