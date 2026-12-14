'use client';

import React from 'react';
import { Skin, WindowId } from '../store/windowStore';

export function WindowsStartLogo({ skin, size = 18 }: { skin: Skin; size?: number }) {
  if (skin === 'win11') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id="w11-tl" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60CDFF" />
            <stop offset="100%" stopColor="#0078D4" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="9.2" height="9.2" rx="1.2" fill="url(#w11-tl)" />
        <rect x="12.8" y="2" width="9.2" height="9.2" rx="1.2" fill="url(#w11-tl)" />
        <rect x="2" y="12.8" width="9.2" height="9.2" rx="1.2" fill="url(#w11-tl)" />
        <rect x="12.8" y="12.8" width="9.2" height="9.2" rx="1.2" fill="url(#w11-tl)" />
      </svg>
    );
  }
  // Windows 10 angled perspective logo
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M2 5.3L10.2 4.1V11.5H2V5.3ZM11.2 4L22 2.4V11.5H11.2V4ZM2 12.5H10.2V19.9L2 18.7V12.5ZM11.2 12.5H22V21.6L11.2 20V12.5Z" />
    </svg>
  );
}

export function AppIcon({ id, skin, size = 24 }: { id: WindowId; skin: Skin; size?: number }) {
  switch (id) {
    case 'browser':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <defs>
            <linearGradient id="edge-a" x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0C59A4" />
              <stop offset="50%" stopColor="#1B9CE2" />
              <stop offset="100%" stopColor="#35D29A" />
            </linearGradient>
            <linearGradient id="edge-b" x1="10" y1="14" x2="28" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0078D4" />
              <stop offset="100%" stopColor="#43E5CA" />
            </linearGradient>
          </defs>
          <path d="M27.5 19.2C26.1 24.4 21.4 28 16 28C9.4 28 4 22.6 4 16C4 10.6 7.6 6 12.7 4.5C15.8 3.6 19.3 4.1 22.1 5.9C25.5 8.1 27.6 11.9 27.6 16C27.6 16.7 27.5 17.3 27.4 17.9C25.7 16.5 23.4 15.8 20.9 16.1C18.2 16.4 16.1 18.4 15.6 20.9C15.2 22.8 16.2 24.7 17.8 25.5C19.8 26.5 22.4 25.8 24.1 24.1C25.6 22.7 26.8 21 27.5 19.2Z" fill="url(#edge-a)" />
          <path d="M16 4C9.4 4 4 9.4 4 16C4 19.3 5.3 22.2 7.5 24.4C6.5 22.4 6.2 20 6.8 17.7C7.8 13.7 11.5 11 15.7 11H26.4C24.5 6.9 20.6 4 16 4Z" fill="url(#edge-b)" opacity="0.9" />
        </svg>
      );
    case 'mail':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="3" y="6" width="26" height="20" rx={skin === 'win11' ? 3 : 1} fill="#0078D4" />
          <path d="M3 8.5L16 17.5L29 8.5" stroke="#50E6FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 24L11.5 15.5M29 24L20.5 15.5" stroke="#28A8EA" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'chat':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="23.5" cy="9.5" r="3" fill="#5059C9" />
          <path d="M20 14H26C27.1 14 28 14.9 28 16V22C28 23.7 26.7 25 25 25H21V14H20Z" fill="#5059C9" />
          <circle cx="15" cy="8.5" r="3.5" fill="#7B83EB" />
          <path d="M9 14H21C22.1 14 23 14.9 23 16V23C23 25.2 21.2 27 19 27H11C8.8 27 7 25.2 7 23V16C7 14.9 7.9 14 9 14Z" fill="#7B83EB" />
          <rect x="3" y="9" width="12" height="12" rx={skin === 'win11' ? 2.5 : 1} fill="#4B53BC" />
          <path d="M6.5 12.5H11.5M9 12.5V18" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'explorer':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <path d="M3 8C3 6.9 3.9 6 5 6H12.2C12.8 6 13.4 6.3 13.8 6.8L15.4 9H27C28.1 9 29 9.9 29 11V24C29 25.1 28.1 26 27 26H5C3.9 26 3 25.1 3 24V8Z" fill="#E8A817" />
          <path d="M3 11.5H29V24C29 25.1 28.1 26 27 26H5C3.9 26 3 25.1 3 24V11.5Z" fill="#FFD452" />
          <rect x="11" y="21" width="10" height="5" rx="1" fill="#0078D4" />
          <rect x="12.5" y="21" width="7" height="2" fill="#50E6FF" />
        </svg>
      );
    case 'terminal':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="3" y="5" width="26" height="22" rx={skin === 'win11' ? 3 : 1} fill="#1E1E1E" stroke="#555" strokeWidth="1.2" />
          <rect x="3" y="5" width="26" height="5" rx={skin === 'win11' ? 2 : 0} fill="#333333" />
          <path d="M8 15L12.5 18.5L8 22" stroke="#CCCCCC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="15" y1="22" x2="21" y2="22" stroke="#CCCCCC" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'run':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="4" y="6" width="24" height="20" rx={skin === 'win11' ? 3 : 1} fill="#2B2B2B" stroke="#0078D4" strokeWidth="1.5" />
          <rect x="4" y="6" width="24" height="5" fill="#0078D4" />
          <path d="M11 15L18 19L11 23V15Z" fill="#60CDFF" />
          <line x1="19" y1="23" x2="24" y2="23" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

export function SearchSvg({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="6.8" cy="6.8" r="4.8" />
      <line x1="10.4" y1="10.4" x2="14.2" y2="14.2" strokeLinecap="round" />
    </svg>
  );
}

export function WifiSvg({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M1.5 5.5C5.2 2.2 10.8 2.2 14.5 5.5" />
      <path d="M4 8.2C6.3 6.2 9.7 6.2 12 8.2" />
      <path d="M6.5 10.8C7.4 10 8.6 10 9.5 10.8" />
      <circle cx="8" cy="13.2" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function VolumeSvg({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 6H4.8L8.5 3V13L4.8 10H2V6Z" fill="currentColor" />
      <path d="M11 5.5C11.8 6.4 11.8 9.6 11 10.5" />
      <path d="M13 3.8C14.6 5.6 14.6 10.4 13 12.2" />
    </svg>
  );
}

export function BatterySvg({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 14" fill="none">
      <rect x="1" y="3" width="13.5" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <rect x="2.8" y="4.8" width="9" height="4.4" rx="0.6" fill="currentColor" />
      <rect x="15.2" y="5.5" width="1.6" height="3" rx="0.6" fill="currentColor" />
    </svg>
  );
}

export function NotificationSvg({ skin, size = 15 }: { skin: Skin; size?: number }) {
  if (skin === 'win11') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
        <path d="M4 6.5C4 4.3 5.8 2.5 8 2.5C10.2 2.5 12 4.3 12 6.5V10L13.5 11.8H2.5L4 10V6.5Z" />
        <path d="M6.5 12.2C6.8 13.1 7.3 13.5 8 13.5C8.7 13.5 9.2 13.1 9.5 12.2" />
      </svg>
    );
  }
  // Win10 Action Center speech bubble
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M2 2.5H14V11.5H7.5L4.5 14V11.5H2V2.5Z" />
      <line x1="4.5" y1="5.5" x2="11.5" y2="5.5" />
      <line x1="4.5" y1="8" x2="9.5" y2="8" />
    </svg>
  );
}

export function PowerSvg({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M4.8 3.6C3.1 4.7 2 6.6 2 8.8C2 12 4.7 14.5 8 14.5C11.3 14.5 14 12 14 8.8C14 6.6 12.9 4.7 11.2 3.6" />
      <line x1="8" y1="1.5" x2="8" y2="7.5" />
    </svg>
  );
}
