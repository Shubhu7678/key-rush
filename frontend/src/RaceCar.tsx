/** Side view of a racer's car, facing the finish line. */
export default function RaceCar({ color }: { color: string }) {
  return (
    <svg className="race-car" viewBox="0 0 68 32" aria-hidden="true">
      <path fill={color} d="M3 21c0-4 2-7 7-7.5l7-1L24 5c1-1.2 2.3-2 4-2h13c1.8 0 3.2.7 4.3 2L52 13l9 2c3 .7 4.5 2.8 4.5 5.5V23c0 1.7-1.3 3-3 3H6c-1.7 0-3-1.3-3-3z" />
      <path fill="#cfeef7" d="M27 6.5h6V13H21.5zM36 6.5h5c.9 0 1.6.3 2.2 1L48 13H36z" />
      <rect fill="#ffe58a" x="61" y="17" width="4.5" height="3.5" rx="1.5" />
      {[17, 51].map((x) => (
        <g key={x}>
          <circle cx={x} cy="25" r="6.5" fill="#2b2b31" />
          <circle cx={x} cy="25" r="2.8" fill="#c9c9d1" />
          {/* spokes, so that a turning wheel can be seen to turn */}
          <path className="race-wheel" d={`M${x - 5.2} 25h10.4M${x} 19.8v10.4`} stroke="#c9c9d1" strokeWidth="1" opacity=".6" />
        </g>
      ))}
    </svg>
  );
}
