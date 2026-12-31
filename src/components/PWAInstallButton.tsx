import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, Tv, X, Check, Copy } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

type GuidePlatform = 'android' | 'tv' | 'ios';

interface PWAInstallButtonProps {
  variant?: 'header' | 'footer';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [platform, setPlatform] = useState<GuidePlatform>(
    isIOS ? 'ios' : isAndroid ? 'android' : 'android',
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setPlatform(isIOS ? 'ios' : 'android');
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentOrigin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Clipboard may be unavailable inside restricted sandboxes.
    }
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          aria-label="Install Iguta Path app"
          title="Install on Android, TV, or iOS"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-white border border-[#D9E2DB] text-xs font-semibold text-[#15803D] hover:bg-[#ECFDF3] hover:border-[#15803D]/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">
            {isInstallable ? 'Install App' : 'Install'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="inline-flex items-center gap-1.5 font-semibold text-[#15803D] hover:underline cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Install on Android &amp; TV
        </button>
      )}

      {showGuide && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#D9E2DB] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Iguta Path icon"
                  className="w-11 h-11 rounded-xl border border-[#D9E2DB] shrink-0"
                />
                <div>
                  <h3
                    id="install-guide-title"
                    className="font-display text-lg font-bold text-[#142119] leading-tight"
                  >
                    Install Iguta Path
                  </h3>
                  <p className="text-xs text-[#4F6356] mt-0.5">
                    Phone, tablet, desktop, and Android TV
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-[#4F6356] hover:bg-[#F6F8F6] hover:text-[#142119] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] border-b-2 border-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Install Now
              </button>
            )}

            <div
              role="tablist"
              aria-label="Device install instructions"
              className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#F6F8F6] p-1 border border-[#D9E2DB]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={platform === 'android'}
                onClick={() => setPlatform('android')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  platform === 'android'
                    ? 'bg-white text-[#15803D] shadow-xs border border-[#D9E2DB]'
                    : 'text-[#4F6356] hover:text-[#142119]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Android
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={platform === 'tv'}
                onClick={() => setPlatform('tv')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  platform === 'tv'
                    ? 'bg-white text-[#15803D] shadow-xs border border-[#D9E2DB]'
                    : 'text-[#4F6356] hover:text-[#142119]'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                TV / APK
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={platform === 'ios'}
                onClick={() => setPlatform('ios')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  platform === 'ios'
                    ? 'bg-white text-[#15803D] shadow-xs border border-[#D9E2DB]'
                    : 'text-[#4F6356] hover:text-[#142119]'
                }`}
              >
                iPhone
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm text-[#24362B] leading-relaxed">
              {platform === 'android' && (
                <ol className="list-decimal pl-5 space-y-2 text-[13px]">
                  <li>Open the published app link in <strong>Google Chrome</strong> on your Android phone.</li>
                  <li>Tap the Chrome menu (<strong>⋮</strong>) in the top right corner.</li>
                  <li>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) and confirm.</li>
                  <li>Iguta Path will appear on your home screen and open full-screen with offline caching.</li>
                </ol>
              )}

              {platform === 'tv' && (
                <ol className="list-decimal pl-5 space-y-2 text-[13px]">
                  <li>First <strong>Publish</strong> this app so it has a live public HTTPS link.</li>
                  <li>On a computer, open <strong>pwabuilder.com</strong> and paste your published URL.</li>
                  <li>Click <strong>Package for Stores → Android</strong> to download your installable <strong>.apk</strong> (for sideloading) and <strong>.aab</strong> (for Google Play).</li>
                  <li>Copy the <strong>.apk</strong> to a USB drive or install it via the <strong>Downloader / Send Files to TV</strong> app on Android TV, Google TV, or Fire TV.</li>
                </ol>
              )}

              {platform === 'ios' && (
                <ol className="list-decimal pl-5 space-y-2 text-[13px]">
                  <li>Open this published app link in <strong>Safari</strong> on iPhone or iPad.</li>
                  <li>Tap the <strong>Share</strong> icon in the toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
                </ol>
              )}
            </div>

            {currentOrigin && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] px-3 py-2">
                <span className="text-[11px] font-mono text-[#4F6356] truncate flex-1">
                  {currentOrigin}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#D9E2DB] px-2.5 py-1 text-[11px] font-semibold text-[#142119] hover:border-[#15803D] cursor-pointer shrink-0"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3 h-3 text-[#15803D]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] py-2 text-xs font-semibold text-[#142119] hover:bg-[#EBF0EC] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
