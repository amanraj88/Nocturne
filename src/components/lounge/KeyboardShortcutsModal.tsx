import React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { X, Keyboard } from 'lucide-react';

export interface KeyboardShortcutsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: React.RefObject<HTMLElement | null>;
}

const SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ['Space'], label: 'Play / Pause (Host)' },
  { keys: ['←', '→'], label: 'Seek −10s / +10s (Host)' },
  { keys: ['M'], label: 'Mute / Unmute' },
  { keys: ['F'], label: 'Toggle Fullscreen' },
  { keys: ['/'], label: 'Focus Queue Search' },
  { keys: ['?'], label: 'Keyboard Shortcuts' },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onOpenChange,
  finalFocus,
}) => {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="nocturne-dialog-backdrop fixed inset-0 z-[140] bg-black/75 backdrop-blur-sm" />
        <Dialog.Viewport className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <Dialog.Popup
            finalFocus={finalFocus}
            className="nocturne-dialog-popup w-full max-w-sm rounded-[24px] p-4 bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-[#242426] shadow-2xl overflow-hidden"
          >
            <div className="pb-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-[10px] bg-[#EAE5DC] dark:bg-[#0A0A0B] border border-black/[0.11] dark:border-[#242426] flex items-center justify-center text-[#181512] dark:text-[#F5F5F4] shrink-0">
                  <Keyboard className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <Dialog.Title className="font-syne text-base font-bold text-[#181512] dark:text-[#F5F5F4] tracking-tight truncate">
                    Keyboard Shortcuts
                  </Dialog.Title>
                  <Dialog.Description className="text-xs text-[#5C564E] dark:text-[#A1A1AA] truncate">
                    Active when not typing in search or chat
                  </Dialog.Description>
                </div>
              </div>
              <Dialog.Close
                render={
                  <button
                    type="button"
                    aria-label="Close keyboard shortcuts"
                    className="nocturne-pressable w-8 h-8 rounded-[10px] bg-[#EAE5DC] dark:bg-[#0A0A0B] border border-black/[0.11] dark:border-[#242426] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] hover:text-[#181512] dark:hover:text-[#F5F5F4] shrink-0"
                  />
                }
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Dialog.Close>
            </div>

            <div className="pt-3.5 space-y-2">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-[10px] bg-[#F5F2EB] dark:bg-[#0A0A0B] border border-black/[0.08] dark:border-[#242426]"
                >
                  <span className="text-xs font-medium text-[#181512] dark:text-[#F5F5F4]">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        className="min-w-[26px] h-6 px-1.5 rounded-[6px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.15] dark:border-[#242426] shadow-[inset_0_-1px_0_rgba(0,0,0,0.12)] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)] font-mono text-[11px] font-semibold text-[#181512] dark:text-[#F5F5F4] inline-flex items-center justify-center"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
