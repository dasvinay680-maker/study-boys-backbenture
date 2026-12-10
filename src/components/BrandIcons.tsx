import React, { useId } from 'react';

export const GraduationCap3D: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => {
  const uid = useId().replace(/:/g, '');
  const topId = `capTop-${uid}`;
  const baseId = `capBase-${uid}`;

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={topId} x1="8" y1="14" x2="56" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5AA2FF" />
          <stop offset="0.55" stopColor="#1E62FF" />
          <stop offset="1" stopColor="#0041D9" />
        </linearGradient>
        <linearGradient id={baseId} x1="18" y1="32" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="#256DFF" />
          <stop offset="1" stopColor="#0035B8" />
        </linearGradient>
      </defs>
      <path
        d="M17 31V43.5C17 47.2 23.7 51 32 51C40.3 51 47 47.2 47 43.5V31L32 37.5L17 31Z"
        fill={`url(#${baseId})`}
      />
      <path
        d="M32 13L5 25.5L32 38L59 25.5L32 13Z"
        fill={`url(#${topId})`}
      />
      <path
        d="M32 13L59 25.5L32 35.5L5 25.5L32 13Z"
        fill="white"
        fillOpacity="0.18"
      />
      <path
        d="M52 28.5V41"
        stroke="#1E62FF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="52" cy="43" r="3.2" fill="#0044E5" />
      <path d="M50 45L49 50H55L54 45H50Z" fill="#2B74FF" />
    </svg>
  );
};

export const Trophy3D: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => {
  const uid = useId().replace(/:/g, '');
  const goldId = `trophyGold-${uid}`;
  const baseId = `trophyBase-${uid}`;

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={goldId} x1="16" y1="10" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE46B" />
          <stop offset="0.5" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={baseId} x1="20" y1="48" x2="44" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <path
        d="M19 16H11C11 26 14.5 31.5 21 32.5"
        stroke="#F59E0B"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M45 16H53C53 26 49.5 31.5 43 32.5"
        stroke="#D97706"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M18 11H46V26C46 34.2 39.8 40.5 32 40.5C24.2 40.5 18 34.2 18 26V11Z"
        fill={`url(#${goldId})`}
      />
      <path d="M23 14H28V27C28 31 26 34 24 35C22.5 32.5 22 29 22 25V14H23Z" fill="white" fillOpacity="0.35" />
      <path
        d="M32 18L34.1 22.3L38.8 23L35.4 26.3L36.2 31L32 28.8L27.8 31L28.6 26.3L25.2 23L29.9 22.3L32 18Z"
        fill="#FFFBEB"
        fillOpacity="0.92"
      />
      <rect x="28.5" y="40" width="7" height="9" rx="2" fill="#D97706" />
      <rect x="20" y="48" width="24" height="7" rx="3.5" fill={`url(#${baseId})`} />
      <rect x="24" y="51" width="16" height="2" rx="1" fill="#FDE68A" fillOpacity="0.7" />
    </svg>
  );
};

export const RisingChartIllustration: React.FC<{ className?: string }> = ({ className = 'w-16 h-14' }) => (
  <svg viewBox="0 0 76 62" fill="none" className={className} aria-hidden="true">
    <rect x="8" y="44" width="11" height="14" rx="4" fill="#FBBF24" />
    <rect x="24" y="36" width="11" height="22" rx="4" fill="#F59E0B" />
    <rect x="40" y="28" width="11" height="30" rx="4" fill="#34D399" />
    <rect x="56" y="18" width="11" height="40" rx="4" fill="#10B981" />
    <path
      d="M10 34C24 32 42 22 61 6"
      stroke="#1E62FF"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path
      d="M52 6H62V16"
      stroke="#1E62FF"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ExploreTileIcon: React.FC<{ kind: string; className?: string }> = ({
  kind,
  className = 'w-9 h-9',
}) => {
  switch (kind) {
    case 'math':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="6" width="32" height="36" rx="8" fill="#1E62FF" />
          <rect x="13" y="11" width="22" height="9" rx="3" fill="#CFE4FF" />
          <circle cx="16" cy="27" r="2.4" fill="white" />
          <circle cx="24" cy="27" r="2.4" fill="white" />
          <circle cx="32" cy="27" r="2.4" fill="#FBBF24" />
          <circle cx="16" cy="34" r="2.4" fill="white" />
          <circle cx="24" cy="34" r="2.4" fill="white" />
          <circle cx="32" cy="34" r="2.4" fill="#FBBF24" />
        </svg>
      );
    case 'science':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M18 9H30" stroke="#0EA5E9" strokeWidth="3.5" strokeLinecap="round" />
          <path
            d="M20 9V19L11.5 34.5C10.1 37 11.9 40 14.8 40H33.2C36.1 40 37.9 37 36.5 34.5L28 19V9"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 29H32.5L35 34.2C35.8 35.8 34.7 37.8 32.8 37.8H15.2C13.3 37.8 12.2 35.8 13 34.2L15.5 29Z"
            fill="#10B981"
          />
          <circle cx="22" cy="33" r="1.8" fill="white" />
          <circle cx="27.5" cy="35" r="1.4" fill="white" />
        </svg>
      );
    case 'english':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M8 14C8 11.8 9.8 10 12 10H22C23.1 10 24 10.9 24 12V37C24 35.5 22.2 34 19.5 34H12C9.8 34 8 32.2 8 30V14Z" fill="#2563EB" />
          <path d="M40 14C40 11.8 38.2 10 36 10H26C24.9 10 24 10.9 24 12V37C24 35.5 25.8 34 28.5 34H36C38.2 34 40 32.2 40 30V14Z" fill="#3B82F6" />
          <path d="M13 17H19M13 22H19M13 27H17" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M29 17H35M29 22H35M29 27H33" stroke="#DBEAFE" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'pdf':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M12 7H29L37 15V38C37 40.2 35.2 42 33 42H12C9.8 42 8 40.2 8 38V11C8 8.8 9.8 7 12 7Z" fill="#EF4444" />
          <path d="M29 7V15H37L29 7Z" fill="#FCA5A5" />
          <text x="22.5" y="30" textAnchor="middle" fill="white" fontSize="11" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">
            PDF
          </text>
        </svg>
      );
    case 'flashcards':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="20" y="10" width="21" height="27" rx="5" transform="rotate(10 20 10)" fill="#FBBF24" />
          <rect x="8" y="12" width="22" height="28" rx="5" transform="rotate(-7 8 12)" fill="#2563EB" />
          <path
            d="M19.5 19.5L21 22.8L24.5 23.3L22 25.8L22.6 29.3L19.5 27.6L16.4 29.3L17 25.8L14.5 23.3L18 22.8L19.5 19.5Z"
            fill="white"
          />
        </svg>
      );
    case 'voice':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="18" y="8" width="12" height="20" rx="6" fill="#0EA5E9" />
          <path d="M12 23C12 29.6 17.4 35 24 35C30.6 35 36 29.6 36 23" stroke="#1E62FF" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M24 35V41M18 41H30" stroke="#1E62FF" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'group':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="15" cy="18" r="5" fill="#60A5FA" />
          <circle cx="33" cy="18" r="5" fill="#34D399" />
          <path d="M7 35C7 29.5 10.6 26 15 26C19.4 26 23 29.5 23 35V37H7V35Z" fill="#3B82F6" />
          <path d="M25 35C25 29.5 28.6 26 33 26C37.4 26 41 29.5 41 35V37H25V35Z" fill="#10B981" />
          <circle cx="24" cy="15.5" r="6" fill="#1E62FF" />
          <path d="M14 36.5C14 30.2 18.5 26 24 26C29.5 26 34 30.2 34 36.5V39H14V36.5Z" fill="#1D4ED8" />
          <path d="M20 33.5H28" stroke="#DBEAFE" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="11" width="32" height="30" rx="7" fill="#7C3AED" />
          <rect x="8" y="11" width="32" height="10" rx="7" fill="#9333EA" />
          <path d="M16 7V14M32 7V14" stroke="#5B21B6" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="14" y="25" width="5" height="5" rx="1.5" fill="white" />
          <rect x="21.5" y="25" width="5" height="5" rx="1.5" fill="#DDD6FE" />
          <rect x="29" y="25" width="5" height="5" rx="1.5" fill="white" />
          <rect x="14" y="32.5" width="5" height="5" rx="1.5" fill="#DDD6FE" />
          <rect x="21.5" y="32.5" width="5" height="5" rx="1.5" fill="white" />
        </svg>
      );
  }
};
