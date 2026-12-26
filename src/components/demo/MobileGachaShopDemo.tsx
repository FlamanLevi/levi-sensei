import React, { useCallback, useState } from 'react';
import { calculateLevel, type StudentProfile } from '@/types/roster';
import { EigoShopModal } from '@/components/student/EigoShopModal';

export const DEMO_GACHA_STARTING_GOLD = 15000;
/** Level 6 (3,000 XP) — cleanly clears the Level 5 / 1,800 XP VIP Showroom gate. */
export const DEMO_GACHA_STARTING_XP = 3000;

export function createDemoGachaProfile(): StudentProfile {
  return {
    schoolId: 'futakotamagawa',
    classId: 'demo',
    attendanceNumber: -1,
    isGuest: true,
    nickname: 'Demo Guest',
    avatar: '🐼',
    xp: DEMO_GACHA_STARTING_XP,
    level: calculateLevel(DEMO_GACHA_STARTING_XP).level,
    gold: DEMO_GACHA_STARTING_GOLD,
    boundAt: Date.now(),
    inventory: {},
    equipped: {},
  };
}

interface MobileGachaShopDemoProps {
  onExit: () => void;
  onOpenSwitcher?: () => void;
}

/**
 * Ephemeral meetup sandbox for the 3D Gachapon Hall & Level 5 VIP Motor Showroom.
 * All spins, unlocks, and equips live strictly in React component state and reset
 * completely on close — never reading or writing Firebase RTDB or local storage.
 */
export const MobileGachaShopDemo: React.FC<MobileGachaShopDemoProps> = ({
  onExit,
  onOpenSwitcher,
}) => {
  const [demoProfile, setDemoProfile] = useState<StudentProfile>(() => createDemoGachaProfile());

  const handleClose = useCallback(() => {
    setDemoProfile(createDemoGachaProfile());
    onExit();
  }, [onExit]);

  return (
    <EigoShopModal
      isOpen={true}
      profile={demoProfile}
      sandboxMode={true}
      onOpenDemoSwitcher={onOpenSwitcher}
      onProfileUpdated={setDemoProfile}
      onClose={handleClose}
    />
  );
};
