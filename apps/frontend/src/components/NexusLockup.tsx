import { useId } from 'react';

/**
 * The Nexus lockup: the braid mark, the lowercase wordmark and the single violet
 * point — the same artwork as `assets/brand/nexus-lockup-horizontal-inverse.svg`
 * and the README header.
 *
 * Inlined rather than referenced so it can take the theme: the wordmark is
 * `currentColor` (light on the dark shell, dark in the light theme) while the
 * mark and the point keep the brand accent. Geometry is copied from the master;
 * `pnpm brand:assets` regenerates the raster set, not this file.
 */
export function NexusLockup({
  className,
  title,
}: {
  className?: string;
  /** Accessible name; omit for a decorative lockup next to a text heading. */
  title?: string;
}) {
  // Mask ids must be unique per instance: two lockups on one page would
  // otherwise share (and corrupt) each other's weave cut-outs.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const mark = `lockup-mark-${id}`;
  const dot = `lockup-dot-${id}`;
  const front = `lockup-front-${id}`;
  const back = `lockup-back-${id}`;

  return (
    <svg
      viewBox="-99.5 -67.3 410.807 80.4"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient
          id={mark}
          gradientUnits="userSpaceOnUse"
          x1="4"
          y1="8"
          x2="28"
          y2="24"
        >
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient
          id={dot}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="1"
          y2="1"
        >
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#9333ea" />
        </linearGradient>
        <mask
          id={front}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="32"
          height="32"
        >
          <rect width="32" height="32" fill="#fff" />
          <circle cx="10" cy="16" r="3.275" fill="#000" />
        </mask>
        <mask
          id={back}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="32"
          height="32"
        >
          <rect width="32" height="32" fill="#fff" />
          <circle cx="22" cy="16" r="3.275" fill="#000" />
        </mask>
      </defs>
      <g transform="translate(-97.75 -68.3) scale(2.563)">
        <path
          d={STRAND_BACK}
          stroke={`url(#${mark})`}
          strokeWidth={3.45}
          strokeLinecap="round"
          fill="none"
          mask={`url(#${back})`}
        />
        <path
          d={STRAND_FRONT}
          stroke={`url(#${mark})`}
          strokeWidth={3.45}
          strokeLinecap="round"
          fill="none"
          mask={`url(#${front})`}
        />
      </g>
      <path d={WORDMARK} fill="currentColor" />
      <circle cx={CIRCLE_X} cy={CIRCLE_Y} r={CIRCLE_R} fill={`url(#${dot})`} />
    </svg>
  );
}

// Geometry (copied from assets/brand/nexus-lockup-horizontal-inverse.svg).
const STRAND_BACK =
  'M 4 20.9 L 4.375 20.876 L 4.75 20.806 L 5.125 20.689 L 5.5 20.527 L 5.875 20.321 L 6.25 20.074 L 6.625 19.788 L 7 19.465 L 7.375 19.109 L 7.75 18.722 L 8.125 18.31 L 8.5 17.875 L 8.875 17.422 L 9.25 16.956 L 9.625 16.48 L 10 16 L 10.375 15.52 L 10.75 15.044 L 11.125 14.578 L 11.5 14.125 L 11.875 13.69 L 12.25 13.278 L 12.625 12.891 L 13 12.535 L 13.375 12.212 L 13.75 11.926 L 14.125 11.679 L 14.5 11.473 L 14.875 11.311 L 15.25 11.194 L 15.625 11.124 L 16 11.1 L 16.375 11.124 L 16.75 11.194 L 17.125 11.311 L 17.5 11.473 L 17.875 11.679 L 18.25 11.926 L 18.625 12.212 L 19 12.535 L 19.375 12.891 L 19.75 13.278 L 20.125 13.69 L 20.5 14.125 L 20.875 14.578 L 21.25 15.044 L 21.625 15.52 L 22 16 L 22.375 16.48 L 22.75 16.956 L 23.125 17.422 L 23.5 17.875 L 23.875 18.31 L 24.25 18.722 L 24.625 19.109 L 25 19.465 L 25.375 19.788 L 25.75 20.074 L 26.125 20.321 L 26.5 20.527 L 26.875 20.689 L 27.25 20.806 L 27.625 20.876 L 28 20.9';
const STRAND_FRONT =
  'M 4 11.1 L 4.375 11.124 L 4.75 11.194 L 5.125 11.311 L 5.5 11.473 L 5.875 11.679 L 6.25 11.926 L 6.625 12.212 L 7 12.535 L 7.375 12.891 L 7.75 13.278 L 8.125 13.69 L 8.5 14.125 L 8.875 14.578 L 9.25 15.044 L 9.625 15.52 L 10 16 L 10.375 16.48 L 10.75 16.956 L 11.125 17.422 L 11.5 17.875 L 11.875 18.31 L 12.25 18.722 L 12.625 19.109 L 13 19.465 L 13.375 19.788 L 13.75 20.074 L 14.125 20.321 L 14.5 20.527 L 14.875 20.689 L 15.25 20.806 L 15.625 20.876 L 16 20.9 L 16.375 20.876 L 16.75 20.806 L 17.125 20.689 L 17.5 20.527 L 17.875 20.321 L 18.25 20.074 L 18.625 19.788 L 19 19.465 L 19.375 19.109 L 19.75 18.722 L 20.125 18.31 L 20.5 17.875 L 20.875 17.422 L 21.25 16.956 L 21.625 16.48 L 22 16 L 22.375 15.52 L 22.75 15.044 L 23.125 14.578 L 23.5 14.125 L 23.875 13.69 L 24.25 13.278 L 24.625 12.891 L 25 12.535 L 25.375 12.212 L 25.75 11.926 L 26.125 11.679 L 26.5 11.473 L 26.875 11.311 L 27.25 11.194 L 27.625 11.124 L 28 11.1';
const WORDMARK =
  'M21.48 -31.1V0H4.1V-54.59H21.29V-44.53H21.73Q23.58 -49.51 27.66 -52.39Q31.74 -55.27 37.79 -55.27Q43.55 -55.27 47.8 -52.71Q52.05 -50.15 54.39 -45.53Q56.74 -40.92 56.74 -34.77V0H39.36V-31.35Q39.36 -35.89 37.06 -38.45Q34.77 -41.02 30.62 -41.02Q27.88 -41.02 25.83 -39.84Q23.78 -38.67 22.63 -36.45Q21.48 -34.23 21.48 -31.1ZM85.98 1.03Q77.38 1.03 71.18 -2.37Q64.98 -5.76 61.69 -12.06Q58.39 -18.36 58.39 -27.1Q58.39 -35.55 61.71 -41.87Q65.03 -48.19 71.09 -51.73Q77.14 -55.27 85.34 -55.27Q91.15 -55.27 96.01 -53.44Q100.87 -51.61 104.41 -48.07Q107.95 -44.53 109.88 -39.36Q111.81 -34.18 111.81 -27.39V-23.1H64.4V-33.11H103.56L95.45 -30.76Q95.45 -34.52 94.33 -37.18Q93.21 -39.84 91.01 -41.31Q88.81 -42.77 85.54 -42.77Q82.27 -42.77 80.02 -41.31Q77.78 -39.84 76.6 -37.23Q75.43 -34.62 75.43 -31.05V-23.88Q75.43 -20.07 76.77 -17.29Q78.12 -14.5 80.58 -13.01Q83.05 -11.52 86.27 -11.52Q88.52 -11.52 90.37 -12.16Q92.23 -12.79 93.55 -14.04Q94.87 -15.28 95.55 -17.04L111.47 -16.6Q110.49 -11.23 107.17 -7.28Q103.85 -3.32 98.48 -1.15Q93.11 1.03 85.98 1.03ZM128.06 -54.59 137 -36.52 146.32 -54.59H163.85L148.62 -27.25L164.44 0H147.01L137 -18.07L127.28 0H109.65L125.52 -27.25L110.43 -54.59ZM199.63 -23.54V-54.59H217.02V0H200.42V-10.16H199.83Q198.07 -5.18 193.73 -2.22Q189.38 0.73 183.23 0.68Q177.66 0.68 173.44 -1.86Q169.21 -4.39 166.85 -9.01Q164.48 -13.62 164.48 -19.78V-54.59H181.86V-23.14Q181.86 -18.75 184.18 -16.19Q186.5 -13.62 190.5 -13.67Q193.09 -13.67 195.14 -14.82Q197.19 -15.97 198.41 -18.16Q199.63 -20.36 199.63 -23.54ZM268.28 -37.89 252.41 -37.5Q252.07 -40.04 249.8 -41.7Q247.53 -43.36 244.11 -43.36Q241.08 -43.36 239.01 -42.16Q236.93 -40.97 236.93 -38.92Q236.93 -37.3 238.23 -36.08Q239.52 -34.86 242.99 -34.18L253.48 -32.23Q261.64 -30.71 265.64 -27.1Q269.65 -23.49 269.65 -17.48Q269.65 -11.87 266.38 -7.71Q263.1 -3.56 257.42 -1.27Q251.73 1.03 244.4 1.03Q232.73 1.03 225.99 -3.78Q219.26 -8.59 218.28 -16.7L235.42 -17.09Q236 -14.11 238.4 -12.57Q240.79 -11.04 244.45 -11.04Q247.82 -11.04 249.92 -12.28Q252.02 -13.53 252.02 -15.53Q252.02 -18.99 245.38 -20.26L235.86 -22.12Q227.7 -23.68 223.67 -27.64Q219.65 -31.59 219.65 -37.89Q219.65 -43.41 222.6 -47.27Q225.55 -51.12 230.97 -53.2Q236.39 -55.27 243.82 -55.27Q254.9 -55.27 261.27 -50.63Q267.64 -46 268.28 -37.89Z';
const CIRCLE_X = '289.307';
const CIRCLE_Y = '-10';
const CIRCLE_R = '10';
