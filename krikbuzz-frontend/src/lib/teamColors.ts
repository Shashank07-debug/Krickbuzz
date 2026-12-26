export interface TeamAccent {
  /** Solid accent color calibrated for >= 5.9:1 contrast on #07100C and #101C16. */
  accent: string;
  /** Subtle tint background for team code chips (always paired with text code). */
  tint: string;
  /** Hairline border tint matching the team accent. */
  border: string;
}

const DEFAULT_ACCENT: TeamAccent = {
  accent: '#9DB0A3',
  tint: 'rgba(157, 176, 163, 0.12)',
  border: 'rgba(157, 176, 163, 0.42)',
};

/**
 * Restrained FLOODLIGHT-compatible accents for the 10 backend team codes.
 * Colour is never the only cue: always pair with the 3/4-letter text code.
 * No official logos, mascots, or player photos.
 */
const TEAM_ACCENTS: Record<string, TeamAccent> = {
  CSK: {
    accent: '#F5D042',
    tint: 'rgba(245, 208, 66, 0.12)',
    border: 'rgba(245, 208, 66, 0.45)',
  },
  DC: {
    accent: '#6BA8FF',
    tint: 'rgba(107, 168, 255, 0.12)',
    border: 'rgba(107, 168, 255, 0.45)',
  },
  GT: {
    accent: '#7FB5C8',
    tint: 'rgba(127, 181, 200, 0.12)',
    border: 'rgba(127, 181, 200, 0.45)',
  },
  KKR: {
    accent: '#E2B952',
    tint: 'rgba(226, 185, 82, 0.12)',
    border: 'rgba(226, 185, 82, 0.45)',
  },
  LSG: {
    accent: '#5ED4C8',
    tint: 'rgba(94, 212, 200, 0.12)',
    border: 'rgba(94, 212, 200, 0.45)',
  },
  MI: {
    accent: '#5AB4FF',
    tint: 'rgba(90, 180, 255, 0.12)',
    border: 'rgba(90, 180, 255, 0.45)',
  },
  PBKS: {
    accent: '#EB7B7B',
    tint: 'rgba(235, 123, 123, 0.12)',
    border: 'rgba(235, 123, 123, 0.45)',
  },
  RR: {
    accent: '#F08AB8',
    tint: 'rgba(240, 138, 184, 0.12)',
    border: 'rgba(240, 138, 184, 0.45)',
  },
  RCB: {
    accent: '#F26C6C',
    tint: 'rgba(242, 108, 108, 0.12)',
    border: 'rgba(242, 108, 108, 0.45)',
  },
  SRH: {
    accent: '#FF9442',
    tint: 'rgba(255, 148, 66, 0.12)',
    border: 'rgba(255, 148, 66, 0.45)',
  },
};

export function getTeamAccent(code: string | undefined | null): TeamAccent {
  if (!code) return DEFAULT_ACCENT;
  const key = code.trim().toUpperCase();
  return TEAM_ACCENTS[key] ?? DEFAULT_ACCENT;
}

export const KNOWN_TEAM_CODES = Object.keys(TEAM_ACCENTS);
