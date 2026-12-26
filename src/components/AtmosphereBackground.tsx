import React from 'react';

interface ParticleSpec {
  left: string;
  top: string;
  size: number;
  color: string;
  glow: string;
  dur: string;
  delay: string;
  dx: string;
  mobileHidden?: boolean;
}

const PARTICLES: ParticleSpec[] = [
  { left: '7%', top: '26%', size: 3, color: '#00D98B', glow: 'rgba(0, 217, 139, 0.65)', dur: '17s', delay: '-2s', dx: '18px' },
  { left: '16%', top: '62%', size: 2.5, color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.6)', dur: '21s', delay: '-7s', dx: '-14px' },
  { left: '24%', top: '38%', size: 2, color: '#F8FAFC', glow: 'rgba(248, 250, 252, 0.45)', dur: '24s', delay: '-11s', dx: '12px', mobileHidden: true },
  { left: '33%', top: '78%', size: 3, color: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.65)', dur: '19s', delay: '-4s', dx: '20px' },
  { left: '41%', top: '22%', size: 2, color: '#00D98B', glow: 'rgba(0, 217, 139, 0.55)', dur: '23s', delay: '-15s', dx: '-12px', mobileHidden: true },
  { left: '49%', top: '54%', size: 3, color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.6)', dur: '20s', delay: '-6s', dx: '15px' },
  { left: '58%', top: '84%', size: 2.5, color: '#00D98B', glow: 'rgba(0, 217, 139, 0.6)', dur: '18s', delay: '-9s', dx: '-18px', mobileHidden: true },
  { left: '66%', top: '34%', size: 3, color: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.6)', dur: '22s', delay: '-13s', dx: '14px' },
  { left: '74%', top: '68%', size: 2, color: '#F8FAFC', glow: 'rgba(248, 250, 252, 0.5)', dur: '25s', delay: '-5s', dx: '-10px', mobileHidden: true },
  { left: '82%', top: '28%', size: 3, color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.65)', dur: '19s', delay: '-10s', dx: '16px' },
  { left: '89%', top: '58%', size: 2.5, color: '#00D98B', glow: 'rgba(0, 217, 139, 0.6)', dur: '23s', delay: '-3s', dx: '-14px' },
  { left: '93%', top: '82%', size: 2, color: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.55)', dur: '20s', delay: '-14s', dx: '-12px', mobileHidden: true },
  { left: '12%', top: '88%', size: 2, color: '#00D98B', glow: 'rgba(0, 217, 139, 0.5)', dur: '22s', delay: '-8s', dx: '16px', mobileHidden: true },
  { left: '61%', top: '16%', size: 2.5, color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.55)', dur: '21s', delay: '-16s', dx: '-15px', mobileHidden: true },
  { left: '29%', top: '14%', size: 2.5, color: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.55)', dur: '26s', delay: '-1s', dx: '10px', mobileHidden: true },
  { left: '46%', top: '72%', size: 2, color: '#00D98B', glow: 'rgba(0, 217, 139, 0.5)', dur: '24s', delay: '-12s', dx: '14px', mobileHidden: true },
];

interface NetworkNode {
  x: number;
  y: number;
  r: number;
  color: string;
  dur: string;
  delay: string;
  mobileHidden?: boolean;
}

const NODES: NetworkNode[] = [
  { x: 110, y: 180, r: 3.2, color: '#00D98B', dur: '7s', delay: '0s' },
  { x: 290, y: 115, r: 2.6, color: '#38BDF8', dur: '8.5s', delay: '-2s' },
  { x: 265, y: 310, r: 2.8, color: '#8B5CF6', dur: '9s', delay: '-4s', mobileHidden: true },
  { x: 470, y: 215, r: 2.4, color: '#00D98B', dur: '6.8s', delay: '-1.5s', mobileHidden: true },
  { x: 640, y: 130, r: 2.8, color: '#38BDF8', dur: '8s', delay: '-3.5s' },
  { x: 760, y: 270, r: 2.4, color: '#8B5CF6', dur: '7.5s', delay: '-5s', mobileHidden: true },
  { x: 960, y: 155, r: 3.2, color: '#38BDF8', dur: '9.2s', delay: '-1s' },
  { x: 1130, y: 265, r: 2.8, color: '#00D98B', dur: '7.8s', delay: '-3s' },
  { x: 1310, y: 145, r: 3, color: '#8B5CF6', dur: '8.4s', delay: '-4.2s', mobileHidden: true },
  { x: 165, y: 560, r: 2.6, color: '#38BDF8', dur: '8.8s', delay: '-2.2s', mobileHidden: true },
  { x: 380, y: 650, r: 3, color: '#00D98B', dur: '7.4s', delay: '-6s' },
  { x: 590, y: 580, r: 2.5, color: '#8B5CF6', dur: '9.5s', delay: '-1.8s', mobileHidden: true },
  { x: 860, y: 640, r: 3.2, color: '#00D98B', dur: '8.2s', delay: '-3.8s' },
  { x: 1080, y: 560, r: 2.6, color: '#38BDF8', dur: '7.2s', delay: '-2.8s', mobileHidden: true },
  { x: 1280, y: 675, r: 3, color: '#38BDF8', dur: '8.6s', delay: '-5.2s' },
];

const EDGES: Array<[number, number, string]> = [
  [0, 1, '#00D98B'],
  [0, 2, '#8B5CF6'],
  [1, 3, '#38BDF8'],
  [2, 3, '#8B5CF6'],
  [3, 4, '#38BDF8'],
  [4, 5, '#8B5CF6'],
  [4, 6, '#38BDF8'],
  [5, 7, '#00D98B'],
  [6, 7, '#38BDF8'],
  [6, 8, '#8B5CF6'],
  [7, 8, '#00D98B'],
  [9, 10, '#38BDF8'],
  [10, 11, '#00D98B'],
  [11, 12, '#8B5CF6'],
  [12, 13, '#00D98B'],
  [13, 14, '#38BDF8'],
  [2, 9, '#8B5CF6'],
  [5, 12, '#38BDF8'],
  [7, 13, '#00D98B'],
];

/**
 * Lightweight, compositor-only futuristic ambient background for the public homepage.
 * Pure CSS gradients + optimized inline SVG waves/network constellation + drifting dots.
 * Never intercepts pointer events or causes horizontal overflow.
 */
export function AtmosphereBackground() {
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#050A12]"
      aria-hidden="true"
    >
      {/* Slow-moving ambient aurora gradient fields */}
      <div
        className="tp-aurora-a absolute -top-[18%] -left-[12%] w-[58vw] max-w-[880px] aspect-square rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 217, 139, 0.2) 0%, rgba(0, 217, 139, 0.06) 42%, transparent 72%)',
          filter: 'blur(72px)',
        }}
      />
      <div
        className="tp-aurora-b absolute top-[6%] -right-[14%] w-[54vw] max-w-[820px] aspect-square rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.16) 0%, rgba(139, 92, 246, 0.09) 44%, transparent 74%)',
          filter: 'blur(80px)',
        }}
      />
      <div
        className="tp-aurora-c absolute top-[38%] -left-[10%] w-[50vw] max-w-[760px] aspect-square rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(139, 92, 246, 0.15) 0%, rgba(56, 189, 248, 0.05) 48%, transparent 74%)',
          filter: 'blur(84px)',
        }}
      />
      <div
        className="tp-aurora-a absolute -bottom-[22%] right-[6%] w-[56vw] max-w-[860px] aspect-square rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 217, 139, 0.14) 0%, rgba(56, 189, 248, 0.06) 46%, transparent 74%)',
          filter: 'blur(84px)',
        }}
      />

      {/* Precision architectural micro-grid masked toward edges */}
      <div
        className="absolute inset-0 subtle-grid opacity-75"
        style={{
          maskImage:
            'radial-gradient(ellipse 85% 75% at 50% 35%, #000 18%, rgba(0,0,0,0.35) 60%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 75% at 50% 35%, #000 18%, rgba(0,0,0,0.35) 60%, transparent 100%)',
        }}
      />

      {/* Abstract flowing gradient waves */}
      <svg
        className="tp-wave-slow absolute inset-x-[-6%] top-[2%] w-[112%] h-[108%] opacity-85"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="tp-wave-emerald" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00D98B" stopOpacity="0" />
            <stop offset="28%" stopColor="#00D98B" stopOpacity="0.22" />
            <stop offset="62%" stopColor="#38BDF8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="tp-wave-purple" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0" />
            <stop offset="35%" stopColor="#8B5CF6" stopOpacity="0.18" />
            <stop offset="72%" stopColor="#38BDF8" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#00D98B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="tp-ribbon-fill-1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00D98B" stopOpacity="0.06" />
            <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.035" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        <path
          d="M-60 320 C 220 210, 480 410, 760 290 C 1030 175, 1240 315, 1500 220 L 1500 440 C 1220 530, 990 365, 730 470 C 460 580, 200 410, -60 490 Z"
          fill="url(#tp-ribbon-fill-1)"
        />
        <path
          d="M-60 320 C 220 210, 480 410, 760 290 C 1030 175, 1240 315, 1500 220"
          stroke="url(#tp-wave-emerald)"
          strokeWidth="1.5"
        />
        <path
          d="M-60 365 C 240 265, 510 460, 790 340 C 1060 225, 1260 365, 1500 275"
          stroke="url(#tp-wave-purple)"
          strokeWidth="1"
          opacity="0.7"
        />
      </svg>

      <svg
        className="tp-wave-slow-rev absolute inset-x-[-6%] top-[10%] w-[112%] h-[96%] opacity-75"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="tp-wave-cyan" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
            <stop offset="30%" stopColor="#38BDF8" stopOpacity="0.16" />
            <stop offset="68%" stopColor="#00D98B" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="tp-ribbon-fill-2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.055" />
            <stop offset="55%" stopColor="#00D98B" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
        </defs>

        <path
          d="M-80 650 C 190 545, 440 735, 740 610 C 1020 495, 1250 645, 1520 535 L 1520 760 C 1230 840, 1000 695, 720 790 C 420 885, 180 735, -80 800 Z"
          fill="url(#tp-ribbon-fill-2)"
        />
        <path
          d="M-80 650 C 190 545, 440 735, 740 610 C 1020 495, 1250 645, 1520 535"
          stroke="url(#tp-wave-cyan)"
          strokeWidth="1.25"
        />
      </svg>

      {/* Subtle interconnected digital network constellation */}
      <svg
        className="absolute inset-0 w-full h-full opacity-65"
        viewBox="0 0 1440 820"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <filter id="tp-dot-glow" x="-150%" y="-150%" width="400%" height="400%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {EDGES.map(([a, b, color], idx) => {
          const n1 = NODES[a];
          const n2 = NODES[b];
          const hideMobile = n1.mobileHidden || n2.mobileHidden;
          return (
            <line
              key={idx}
              x1={n1.x}
              y1={n1.y}
              x2={n2.x}
              y2={n2.y}
              stroke={color}
              strokeOpacity="0.11"
              strokeWidth="0.9"
              className={hideMobile ? 'hidden sm:inline' : undefined}
            />
          );
        })}

        {NODES.map((node, idx) => (
          <g
            key={idx}
            className={node.mobileHidden ? 'hidden sm:inline' : undefined}
          >
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r * 2.8}
              fill={node.color}
              fillOpacity="0.09"
            />
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              fill={node.color}
              filter="url(#tp-dot-glow)"
              className="tp-node-dot"
              style={
                {
                  '--tp-dur': node.dur,
                  '--tp-delay': node.delay,
                } as React.CSSProperties
              }
            />
          </g>
        ))}
      </svg>

      {/* Gently floating glowing particles */}
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className={`tp-particle absolute rounded-full ${p.mobileHidden ? 'hidden sm:block' : ''}`}
          style={
            {
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              boxShadow: `0 0 ${p.size * 3.5}px ${p.glow}`,
              '--tp-dur': p.dur,
              '--tp-delay': p.delay,
              '--tp-dx': p.dx,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Soft edge vignette for high contrast and effortless readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 85% at 50% 42%, transparent 45%, rgba(5, 10, 18, 0.72) 100%)',
        }}
      />
    </div>
  );
}
