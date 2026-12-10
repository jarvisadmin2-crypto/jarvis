import { useRef, useState } from "react";

type Props = { mark: string };

export default function ArmorIllustration({ mark }: Props) {
  const [angle, setAngle] = useState(0);
  const pointerX = useRef<number | null>(null);

  return (
    <svg
      className="armor-illustration"
      viewBox="40 110 360 465"
      role="img"
      aria-label={`${mark} red and gold powered armour, front view`}
      onPointerDown={(event) => {
        pointerX.current = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (pointerX.current === null) return;
        const delta = event.clientX - pointerX.current;
        pointerX.current = event.clientX;
        setAngle((value) => Math.max(-24, Math.min(24, value + delta * .35)));
      }}
      onPointerUp={() => { pointerX.current = null; }}
      onPointerCancel={() => { pointerX.current = null; }}
    >
      <defs>
        <linearGradient id="armor-crimson" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fa5946" />
          <stop offset=".28" stopColor="#cb1933" />
          <stop offset=".68" stopColor="#650e22" />
          <stop offset="1" stopColor="#dc3942" />
        </linearGradient>
        <linearGradient id="armor-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0b4" />
          <stop offset=".32" stopColor="#dca747" />
          <stop offset=".7" stopColor="#79501f" />
          <stop offset="1" stopColor="#efc66a" />
        </linearGradient>
        <filter id="arc-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g className="armor-blueprint" aria-hidden="true">
        <circle cx="220" cy="340" r="202" fill="none" stroke="#21485a" strokeWidth="1" strokeDasharray="2 9" opacity=".58" />
        <circle cx="220" cy="340" r="188" fill="none" stroke="#163243" strokeWidth="1" opacity=".55" />
        <path d="M220 122v31m0 374v28M48 340h34m276 0h34M98 218l22 22m200 200 22 22M98 462l22-22m200-200 22-22" fill="none" stroke="#2a6275" strokeWidth="1" opacity=".48" />
        <path d="M76 340h22m266 0h-22M220 150v18m0 344v-18" stroke="#30a9be" strokeWidth="2" opacity=".5" />
      </g>
      <g className="armor-turn" style={{ transform: `perspective(900px) rotateY(${angle}deg)` }}>
        <ellipse cx="220" cy="558" rx="103" ry="12" fill="#07111b" />
        <path d="M182 438h76l-2 98-12 17h-27l-6-77h-7l-7 77h-27l-12-17z" fill="#171f2b" stroke="#081019" strokeWidth="8" />

        <path d="M183 426l37 8 35-8 8 42-13 29h-24l-7-34-7 34h-25l-13-29z" fill="#b71831" stroke="#641128" strokeWidth="5" />
        <path d="M182 439l24 5-3 39-21 3-9-17zM234 444l24-5 9 30-9 17-21-3z" fill="#e63748" stroke="#ff9562" strokeWidth="2" />
        <path d="M202 442l18 7 18-7-4 23-14 13-14-13z" fill="#222c3a" stroke="#ffc95e" strokeWidth="4" />
        <path d="M181 492l28 2-3 43-30 4-7-13zM231 494l28-2 12 36-7 13-30-4z" fill="#c21c34" stroke="#6f1427" strokeWidth="4" />
        <path d="M175 520l30-4 1 25-29 5-8-11zM235 516l30 4 6 15-8 11-29-5z" fill="#d9a844" stroke="#ffdc79" strokeWidth="3" />
        <path d="M166 541l39-3-2 20-36 4-10-9zM235 538l39 3 9 12-10 9-36-4z" fill="#8b142b" stroke="#e45c50" strokeWidth="3" />
        <path d="M160 556l45-4-2 19h-47zM235 552l45 4 4 15h-47z" fill="#202a36" stroke="#526171" strokeWidth="3" />
        <path d="M166 560h36v6h-39zM238 560h36l3 6h-39z" fill="#ffc85a" />

        <path d="M163 216l57-19 57 19 24 72-19 119-62 30-62-30-19-119z" fill="url(#armor-crimson)" stroke="#571124" strokeWidth="7" />
        <path d="M163 223l43-17 8 71-32 37-27-31zM277 223l-43-17-8 71 32 37 27-31z" fill="url(#armor-gold)" stroke="#ffeb9b" strokeWidth="3" />
        <path d="M174 314l29-27 17 15 17-15 29 27-15 75-31 20-31-20z" fill="url(#armor-crimson)" stroke="#f47a55" strokeWidth="3" />
        <path d="M220 310l27 22-27 41-27-41z" fill="#33def3" stroke="#e2ffff" strokeWidth="5" filter="url(#arc-glow)" />
        <path d="M220 319l16 13-16 25-16-25z" fill="#c2fbff" />
        <path d="M185 389l35 11 35-11-8 34-27 14-27-14z" fill="url(#armor-gold)" stroke="#ffdc79" strokeWidth="4" />
        <path d="M197 429l23 8 23-8-5 13-18 8-18-8z" fill="#1a2632" stroke="#81909d" strokeWidth="3" />

        <path d="M164 223l-41-13-28 25 6 45 37 19 29-28z" fill="url(#armor-crimson)" stroke="#6a1526" strokeWidth="6" />
        <path d="M132 218l-24 6-8 23 28 19 17-29z" fill="url(#armor-gold)" stroke="#ffe18a" strokeWidth="3" />
        <path d="M276 223l41-13 28 25-6 45-37 19-29-28z" fill="url(#armor-crimson)" stroke="#6a1526" strokeWidth="6" />
        <path d="M308 218l24 6 8 23-28 19-17-29z" fill="url(#armor-gold)" stroke="#ffe18a" strokeWidth="3" />

        <path d="M107 267l33 7-3 78-25 20-20-15 1-60z" fill="#99152b" stroke="#5b1426" strokeWidth="5" />
        <path d="M333 267l-33 7 3 78 25 20 20-15-1-60z" fill="#99152b" stroke="#5b1426" strokeWidth="5" />
        <path d="M104 279l31 6-3 39-29-5zM336 279l-31 6 3 39 29-5z" fill="#e23a46" stroke="#ff9760" strokeWidth="2" />
        <ellipse cx="122" cy="355" rx="19" ry="14" fill="#182431" stroke="#d5a949" strokeWidth="5" />
        <ellipse cx="318" cy="355" rx="19" ry="14" fill="#182431" stroke="#d5a949" strokeWidth="5" />
        <path d="M100 365l34-3 9 76-13 24-27-1-13-25z" fill="#b71931" stroke="#641329" strokeWidth="5" />
        <path d="M340 365l-34-3-9 76 13 24 27-1 13-25z" fill="#b71931" stroke="#641329" strokeWidth="5" />
        <path d="M96 377l36-3-4 42-34 2zM344 377l-36-3 4 42 34 2z" fill="#dba943" stroke="#ffdd7b" strokeWidth="3" />
        <path d="M95 429l30 2 7 27-11 20-23-4-9-23z" fill="#c52035" stroke="#711429" strokeWidth="4" />
        <path d="M345 429l-30 2-7 27 11 20 23-4 9-23z" fill="#c52035" stroke="#711429" strokeWidth="4" />
        <path d="M95 438l30 2 2 17-31 4zM345 438l-30 2-2 17 31 4z" fill="#f1bd56" stroke="#ffe38d" strokeWidth="2" />
        <path d="M97 466l25 2-3 17h-25l-7-11zM343 466l-25 2 3 17h25l7-11z" fill="#202b36" stroke="#607181" strokeWidth="3" />

        <path d="M186 204l-4-28 12-20h52l12 20-4 28-15 23h-38z" fill="#a8122a" stroke="#5c1123" strokeWidth="6" />
        <path d="M190 169l8-18h44l8 18-11 30h-38z" fill="url(#armor-gold)" stroke="#ffdc78" strokeWidth="4" />
        <path d="M198 176l16 3-3 7-13-2zM242 176l-16 3 3 7 13-2z" fill="#9ff6ff" stroke="#f3ffff" strokeWidth="2" />
        <path d="M215 184h10l-3 21h-5z" fill="#b31a30" />
        <path d="M205 207h30l-6 12h-18z" fill="#d69f3d" stroke="#ffe18c" strokeWidth="2" />
        <path d="M185 166l8-24 11-12h33l11 12 8 24-12-7h-47z" fill="#bd1931" stroke="#681225" strokeWidth="6" />
        <path d="M201 139h38l10 19h-58z" fill="#ecbd59" stroke="#ffe79a" strokeWidth="3" />
        <path d="M212 145h16l7 11h-30z" fill="#a81029" />
        <path d="M192 153l8-14M248 153l-8-14" stroke="#ff7a59" strokeWidth="3" />

        <path d="M158 238l19 12M282 238l-19 12M167 344h20M273 344h-20M148 296l-10 20M292 296l10 20" fill="none" stroke="#ffc95e" strokeWidth="3" opacity=".85" />
        <path d="M220 235v34M185 398l9 9M255 398l-9 9M151 371l-8 7M289 371l8 7" fill="none" stroke="#ffb25c" strokeWidth="2" opacity=".8" />
      </g>
    </svg>
  );
}
