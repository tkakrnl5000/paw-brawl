import type { CharacterId } from '@party/shared';

export const ANIMAL_ICONS: Record<CharacterId, string> = {
  dog: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <polygon points="12,26 16,10 26,20" fill="#e69f48"/>
    <polygon points="52,26 48,10 38,20" fill="#e69f48"/>
    <polygon points="15,24 17.5,14 23,20" fill="#f3d4b0"/>
    <polygon points="49,24 46.5,14 41,20" fill="#f3d4b0"/>
    <circle cx="32" cy="37" r="19" fill="#e69f48"/>
    <ellipse cx="32" cy="44" rx="16" ry="11" fill="#f7eedc"/>
    <path d="M13,29 Q32,12 51,29 L51,33 Q32,26 13,33 Z" fill="#e04a4a"/>
    <rect x="24" y="24" width="16" height="5" rx="2.5" fill="#e69f48"/>
    <rect x="23" y="27" width="18" height="3.2" rx="1.6" fill="#c93838"/>
    <circle cx="24" cy="36" r="2.8" fill="#1b222c"/>
    <circle cx="40" cy="36" r="2.8" fill="#1b222c"/>
    <circle cx="23.2" cy="35.1" r="1" fill="#fff"/>
    <circle cx="39.2" cy="35.1" r="1" fill="#fff"/>
    <ellipse cx="32" cy="42" rx="4.2" ry="3" fill="#262426"/>
  </svg>`,
  cat: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <polygon points="14,27 17,9 29,20" fill="#6d7e91"/>
    <polygon points="50,27 47,9 35,20" fill="#6d7e91"/>
    <polygon points="17,24 19,14 26,20" fill="#ef9aa8"/>
    <polygon points="47,24 45,14 38,20" fill="#ef9aa8"/>
    <circle cx="32" cy="38" r="18.5" fill="#6d7e91"/>
    <path d="M14,28 Q32,11 50,28 L50,32 Q32,26 14,32 Z" fill="#e65a88"/>
    <path d="M13,29 Q32,23 51,29 L51,34 Q32,28 13,34 Z" fill="#d44675"/>
    <polygon points="21,47 32,33 43,47" fill="#f3f2ed"/>
    <ellipse cx="32" cy="46" rx="12" ry="7" fill="#f3f2ed"/>
    <ellipse cx="23.5" cy="37.5" rx="4.2" ry="3.2" fill="#f2b33d"/>
    <ellipse cx="40.5" cy="37.5" rx="4.2" ry="3.2" fill="#f2b33d"/>
    <circle cx="23.5" cy="38" r="2" fill="#1b222c"/>
    <circle cx="40.5" cy="38" r="2" fill="#1b222c"/>
    <rect x="18" y="33.5" width="11" height="3.2" fill="#6d7e91"/>
    <rect x="35" y="33.5" width="11" height="3.2" fill="#6d7e91"/>
    <polygon points="29,42 35,42 32,45.2" fill="#ef9aa8"/>
  </svg>`,
  duck: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="38" r="18.5" fill="#f2cb4d"/>
    <path d="M16,25 L20,12 Q32,9 44,12 L48,25 Z" fill="#7b589c"/>
    <path d="M15,24 Q32,20 49,24 L49,28 Q32,24 15,28 Z" fill="#8cc657"/>
    <path d="M9,31 Q32,22 55,31 L52,34 Q32,27 12,34 Z" fill="#7b589c"/>
    <circle cx="23.5" cy="37" r="3" fill="#1b222c"/>
    <circle cx="40.5" cy="37" r="3" fill="#1b222c"/>
    <circle cx="22.6" cy="36" r="1" fill="#fff"/>
    <circle cx="39.6" cy="36" r="1" fill="#fff"/>
    <circle cx="17.5" cy="42" r="3.5" fill="#f2937e" opacity="0.7"/>
    <circle cx="46.5" cy="42" r="3.5" fill="#f2937e" opacity="0.7"/>
    <ellipse cx="32" cy="44" rx="11" ry="5.5" fill="#ec7b2e"/>
  </svg>`,
  bear: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="15" cy="20" r="8" fill="#a86c43"/>
    <circle cx="49" cy="20" r="8" fill="#a86c43"/>
    <circle cx="15" cy="20" r="4.2" fill="#f1dec2"/>
    <circle cx="49" cy="20" r="4.2" fill="#f1dec2"/>
    <circle cx="32" cy="35" r="19.5" fill="#a86c43"/>
    <ellipse cx="32" cy="41.5" rx="11" ry="8" fill="#f1dec2"/>
    <circle cx="24" cy="31" r="3" fill="#1b222c"/>
    <circle cx="40" cy="31" r="3" fill="#1b222c"/>
    <circle cx="23" cy="30" r="1" fill="#fff"/>
    <circle cx="39" cy="30" r="1" fill="#fff"/>
    <ellipse cx="32" cy="37.5" rx="4.5" ry="3.2" fill="#3a251a"/>
    <polygon points="18,51 46,51 32,61" fill="#cf423c"/>
  </svg>`,
  frog: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="21" cy="21" r="10" fill="#7bb050"/>
    <circle cx="43" cy="21" r="10" fill="#7bb050"/>
    <circle cx="21" cy="21" r="6.8" fill="#f5f4ef"/>
    <circle cx="43" cy="21" r="6.8" fill="#f5f4ef"/>
    <circle cx="21.5" cy="21.5" r="4.3" fill="#1b222c"/>
    <circle cx="42.5" cy="21.5" r="4.3" fill="#1b222c"/>
    <circle cx="20" cy="20" r="1.4" fill="#fff"/>
    <circle cx="41" cy="20" r="1.4" fill="#fff"/>
    <ellipse cx="32" cy="39" rx="22" ry="16" fill="#7bb050"/>
    <path d="M13,43 Q32,55 51,43 Q46,55 32,55 Q18,55 13,43 Z" fill="#d5dca4"/>
    <circle cx="16.5" cy="38" r="3.6" fill="#ea8e74" opacity="0.75"/>
    <circle cx="47.5" cy="38" r="3.6" fill="#ea8e74" opacity="0.75"/>
    <path d="M19,41 Q32,48 45,41" fill="none" stroke="#28401a" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`,
  rabbit: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <ellipse cx="21" cy="17" rx="5.5" ry="14" transform="rotate(-10 21 17)" fill="#f2f3f5"/>
    <ellipse cx="21.5" cy="18" rx="3" ry="9.5" transform="rotate(-10 21.5 18)" fill="#f2a8b6"/>
    <ellipse cx="42" cy="18" rx="5.5" ry="11" transform="rotate(14 42 18)" fill="#f2f3f5"/>
    <ellipse cx="48" cy="17" rx="5" ry="8" transform="rotate(62 48 17)" fill="#f2f3f5"/>
    <circle cx="32" cy="40" r="18.5" fill="#f2f3f5"/>
    <rect x="13" y="25" width="38" height="10" rx="5" fill="#2e3136"/>
    <rect x="16" y="23" width="32" height="11.5" rx="5.5" fill="#ffffff" stroke="#2e3136" stroke-width="2"/>
    <rect x="19" y="25.2" width="26" height="7.2" rx="3.5" fill="#7bc8e2"/>
    <circle cx="24" cy="40" r="2.8" fill="#1b222c"/>
    <circle cx="40" cy="40" r="2.8" fill="#1b222c"/>
    <circle cx="23.2" cy="39" r="1" fill="#fff"/>
    <circle cx="39.2" cy="39" r="1" fill="#fff"/>
    <polygon points="29.5,44 34.5,44 32,47" fill="#e88ca0"/>
    <rect x="29.8" y="48.5" width="4.4" height="3.2" rx="1" fill="#ffffff" stroke="#c8cdd4" stroke-width="0.8"/>
  </svg>`,
};
