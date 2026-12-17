import { useState } from 'react';
import { Stethoscope } from 'lucide-react';

interface ClinicAvatarProps {
  clinicName: string;
  sizeClass?: string;
}

const AVATAR_URL = '/src/assets/images/clinic_reception_avatar_1797503766284.jpg';

export function ClinicAvatar({ clinicName, sizeClass = 'w-10 h-10' }: ClinicAvatarProps) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0`}
        aria-label={clinicName}
      >
        <Stethoscope className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={AVATAR_URL}
      alt={`${clinicName} receptionist`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClass} rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100`}
    />
  );
}
