import React from 'react';

const WIDTH = 1200;
const BASE = 150;
const HEIGHT = 210;
const SWEEP = '6s';

// One heartbeat as on an ECG strip: [wave height, centre in seconds from the peak, width in seconds].
const WAVES = [[0.13, -0.17, 0.024], [-0.12, -0.034, 0.009], [1, 0, 0.0105], [-0.24, 0.034, 0.0105], [0.26, 0.23, 0.036], [0.1, 0.275, 0.028]];
// Usual paper scale (25 mm a second, 10 mm a millivolt), with a peak of 120 units: 300 units a second.
const PER_SECOND = 300;
const PEAK = 120;
// A quiet line first, then the beats.
const BEATS = [560, 815, 1070];

const heightAt = (x: number) => BASE - PEAK * BEATS.reduce((sum, beat) => sum + WAVES.reduce((s, [h, at, w]) => s + h * Math.exp(-(((x - beat) / PER_SECOND - at) ** 2) / (2 * w * w)), 0), 0);
const POINTS = Array.from({ length: WIDTH / 2 + 1 }, (_, i) => [i * 2, heightAt(i * 2)] as const);
const LINE = `M${POINTS.map(([x, y]) => `${x} ${y.toFixed(1)}`).join('L')}`;
const HEIGHTS = POINTS.map(([, y]) => y.toFixed(1)).join(';');

/** The heartbeat from the logo as a monitor shows it: a point runs over the line and what it drew slowly fades. */
export const Heartbeat: React.FC<{ still: boolean }> = ({ still }) => (
  <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" className="heartbeat">
    {!still && (
      <defs>
        <linearGradient id="beat-fade"><stop offset="0" stopColor="#fff" stopOpacity=".1" /><stop offset=".45" stopColor="#fff" stopOpacity=".3" /><stop offset="1" stopColor="#fff" /></linearGradient>
        <mask id="beat-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={WIDTH} height={HEIGHT}>
          {/* This sweep, and the previous one ahead of it. */}
          <g>
            <rect x={-WIDTH} width={WIDTH} height={HEIGHT} fill="url(#beat-fade)" />
            <rect width={WIDTH} height={HEIGHT} fill="url(#beat-fade)" />
            <animateTransform attributeName="transform" type="translate" from="0 0" to={`${WIDTH} 0`} dur={SWEEP} repeatCount="indefinite" />
          </g>
        </mask>
      </defs>
    )}
    <path d={LINE} mask={still ? undefined : 'url(#beat-mask)'} fill="none" stroke="rgb(var(--color-marker))" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    {!still && (
      <circle r="5" fill="rgb(var(--color-marker))">
        <animate attributeName="cx" from="0" to={WIDTH} dur={SWEEP} repeatCount="indefinite" />
        <animate attributeName="cy" values={HEIGHTS} dur={SWEEP} repeatCount="indefinite" />
      </circle>
    )}
  </svg>
);
