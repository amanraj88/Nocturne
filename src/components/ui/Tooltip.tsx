import React from 'react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';

export interface NocturneTooltipProviderProps {
  children: React.ReactNode;
}

export const NocturneTooltipProvider: React.FC<NocturneTooltipProviderProps> = ({ children }) => {
  return (
    <BaseTooltip.Provider delay={600} timeout={300}>
      {children}
    </BaseTooltip.Provider>
  );
};

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
  sideOffset?: number;
  align?: 'start' | 'center' | 'end';
  disabled?: boolean;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = 'top',
  sideOffset = 8,
  align = 'center',
  disabled = false,
}) => {
  if (disabled || !content) {
    return children;
  }

  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={sideOffset} align={align} className="z-[120]">
          <BaseTooltip.Popup className="nocturne-tooltip nocturne-surface-ring pointer-events-none select-none rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium leading-none bg-[#FCFBF8] text-[#181512] dark:bg-[#0F0F10] dark:text-[#F5F5F4] border border-black/[0.11] dark:border-[#242426] shadow-md">
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
};
