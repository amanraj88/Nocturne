import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { formatRoomTitle } from '@/lib/utils';
import { ActiveRoomGuardModal } from '@/components/lounge/ActiveRoomGuardModal';

interface GuardRoomActionOptions {
  targetSlugOrId?: string | null;
  onProceed: () => void | Promise<void>;
}

interface ActiveRoomGuardContextValue {
  /**
   * Checks whether the user is already in a different active room before performing
   * a join, create, or launch action.
   * - If no room is active, runs `onProceed` immediately.
   * - If `targetSlugOrId` matches the active room, routes directly back to it.
   * - Otherwise opens `ActiveRoomGuardModal` and holds `onProceed` until Leave/End completes.
   */
  guardRoomAction: (options: GuardRoomActionOptions) => boolean;
}

const ActiveRoomGuardContext = createContext<ActiveRoomGuardContextValue | undefined>(undefined);

export const ActiveRoomGuardProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const router = useRouter();
  const { currentRoom, isHost, leaveRoom, endRoom } = useLounge();

  const [isOpen, setIsOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'leave' | 'end' | null>(null);
  const pendingActionRef = useRef<(() => void | Promise<void>) | null>(null);

  const activeRoomId = currentRoom?.id || '';
  const activeRoomSlug = currentRoom?.slug || '';
  const activeRoomTitle =
    formatRoomTitle(currentRoom?.title, activeRoomSlug, activeRoomId) ||
    activeRoomSlug ||
    'your current room';

  const guardRoomAction = useCallback(
    ({ targetSlugOrId, onProceed }: GuardRoomActionOptions): boolean => {
      if (!activeRoomId || !activeRoomSlug) {
        void onProceed();
        return true;
      }

      const normalizedTarget = (targetSlugOrId || '').trim().toLowerCase();
      if (
        normalizedTarget &&
        (normalizedTarget === activeRoomId.toLowerCase() ||
          normalizedTarget === activeRoomSlug.toLowerCase())
      ) {
        void router.push(`/room/${encodeURIComponent(activeRoomSlug)}`);
        return true;
      }

      pendingActionRef.current = onProceed;
      setIsOpen(true);
      return false;
    },
    [activeRoomId, activeRoomSlug, router]
  );

  const handleClose = useCallback(() => {
    pendingActionRef.current = null;
    setIsOpen(false);
  }, []);

  const handleReturn = useCallback(() => {
    pendingActionRef.current = null;
    setIsOpen(false);
    if (activeRoomSlug) {
      void router.push(`/room/${encodeURIComponent(activeRoomSlug)}`);
    }
  }, [activeRoomSlug, router]);

  const handleLeave = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('leave');
    const nextAction = pendingActionRef.current;
    pendingActionRef.current = null;
    try {
      await leaveRoom();
      setIsOpen(false);
      if (nextAction) {
        void nextAction();
      }
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, leaveRoom]);

  const handleEnd = useCallback(async () => {
    if (busyAction || !isHost) return;
    setBusyAction('end');
    const nextAction = pendingActionRef.current;
    pendingActionRef.current = null;
    try {
      const ended = await endRoom();
      if (ended) {
        setIsOpen(false);
        if (nextAction) {
          void nextAction();
        }
      }
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, isHost, endRoom]);

  return (
    <ActiveRoomGuardContext.Provider value={{ guardRoomAction }}>
      {children}
      <ActiveRoomGuardModal
        open={isOpen && Boolean(activeRoomId && activeRoomSlug)}
        activeRoomTitle={activeRoomTitle}
        isHost={isHost}
        busyAction={busyAction}
        onReturn={handleReturn}
        onLeave={() => void handleLeave()}
        onEnd={isHost ? () => void handleEnd() : undefined}
        onClose={handleClose}
      />
    </ActiveRoomGuardContext.Provider>
  );
};

export function useActiveRoomGuard(): ActiveRoomGuardContextValue {
  const ctx = useContext(ActiveRoomGuardContext);
  if (!ctx) {
    throw new Error('useActiveRoomGuard must be used within an ActiveRoomGuardProvider');
  }
  return ctx;
}
