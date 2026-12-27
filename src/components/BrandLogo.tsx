import React from 'react';
import { usePlatform } from '../contexts/PlatformContext';
import { isValidSafeUrl } from '../lib/validators';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const { settings, portalSettings } = usePlatform();
  const logoUrl = portalSettings.logoUrl || settings.logoUrl;
  const siteName = portalSettings.websiteName || settings.siteName || 'TASKPAY.COM';
  const hasCustomLogo = logoUrl && isValidSafeUrl(logoUrl);

  const iconSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      {hasCustomLogo ? (
        <img
          src={logoUrl}
          alt={siteName}
          referrerPolicy="no-referrer"
          className={`${iconSize} rounded-lg object-contain bg-[#0D1726] p-0.5`}
        />
      ) : (
        <svg
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${iconSize} shrink-0`}
          aria-hidden="true"
        >
          <rect width="36" height="36" rx="9" fill="#0D1726" />
          <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.25" stroke="url(#tp_border)" strokeWidth="1.5" />
          <path
            d="M10.5 18.5L15.2 23.2L25.5 12.8"
            stroke="#00D98B"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M21.5 23.5H26"
            stroke="#38BDF8"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="tp_border" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop stopColor="#00D98B" stopOpacity="0.6" />
              <stop offset="0.5" stopColor="#38BDF8" stopOpacity="0.25" />
              <stop offset="1" stopColor="#8B5CF6" stopOpacity="0.5" />
            </linearGradient>
          </defs>
        </svg>
      )}
      <span
        className={`font-heading font-bold tracking-tight text-[#F8FAFC] ${textSize}`}
      >
        {siteName.replace(/\.COM$/i, '')}
        <span className="text-[#00D98B]">
          {/\.COM$/i.test(siteName) ? '.COM' : ''}
        </span>
      </span>
    </span>
  );
}
