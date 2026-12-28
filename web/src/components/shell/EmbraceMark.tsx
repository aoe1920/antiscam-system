import { useId } from "react";

export default function EmbraceMark() {
  const id = useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${id}-${name})`;
  return (
    <svg aria-hidden="true" className="embrace-mark" viewBox="0 0 100 100" fill="none">
      <defs>
        <radialGradient id={id + "-pearl"} cx=".5" cy=".46" r=".55" fx=".28" fy=".19">
          <stop stopColor="white" />
          <stop offset=".28" stopColor="#fffefa" />
          <stop offset=".56" stopColor="#e1e1f4" />
          <stop offset=".78" stopColor="#dfc9bd" />
          <stop offset=".92" stopColor="#fff1dc" />
          <stop offset="1" stopColor="#fff" />
        </radialGradient>
        <linearGradient id={id + "-silk"} x1="0" y1=".76" x2=".92" y2=".15">
          <stop stopColor="var(--wing-edge)" />
          <stop offset=".32" stopColor="var(--wing-mid)" />
          <stop offset=".61" stopColor="var(--wing-deep)" />
          <stop offset=".88" stopColor="var(--wing-mid)" />
          <stop offset="1" stopColor="var(--wing-light)" />
        </linearGradient>
        <linearGradient id={id + "-fold"} x1="0" y1=".5" x2="1" y2=".5">
          <stop stopColor="var(--wing-deep)" />
          <stop offset=".68" stopColor="var(--wing-mid)" />
          <stop offset="1" stopColor="var(--wing-light)" />
        </linearGradient>
        <g id={id + "-wing"}>
          <path d="M22 12C17 25 15 33 26 41L9 32Q11 18 22 12Z" fill={paint("fold")} />
          <path d="M22 12C-8 31 4 65 50 97C50 67 47 54 26 41C12 32 9 23 22 12Z"
            fill={paint("silk")} stroke="var(--wing-edge)" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M22 12C9 23 12 32 26 41C45 53 49 63 50 85"
            stroke="var(--wing-light)" strokeWidth="1.45" strokeLinecap="round" />
        </g>
      </defs>
      <use href={"#" + id + "-wing"} />
      <use href={"#" + id + "-wing"} transform="translate(100 0) scale(-1 1)" />
      <circle cx="50" cy="22.5" r="19.6" fill={paint("pearl")} />
    </svg>
  );
}
