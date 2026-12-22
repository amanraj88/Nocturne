import React from 'react';
import { Toaster } from 'sonner';
import { useLounge } from '@/context/LoungeContext';

export const NocturneToaster: React.FC = () => {
  const { theme } = useLounge();

  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      visibleToasts={3}
      closeButton={false}
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: 96, left: 16, right: 16 }}
      toastOptions={{
        className:
          'nocturne-surface-ring !border !border-black/[0.11] dark:!border-[#242426] !bg-[#FCFBF8] dark:!bg-[#0F0F10] !text-[#181512] dark:!text-[#F5F5F4] !rounded-[12px] !text-[13px] !font-sans',
      }}
    />
  );
};
