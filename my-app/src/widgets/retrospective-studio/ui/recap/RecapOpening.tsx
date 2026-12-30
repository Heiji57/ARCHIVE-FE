import { useEffect, useRef } from "react";
import type { SummaryKind } from "@/entities/summary/model/types";
import { useLatestRef } from "@/shared/lib/useLatestRef";

export interface OpeningStop {
  label: string;
  title: string;
  count: number;
}

/** 점 사이 세로 간격(시안 단위). */
const GAP: Record<SummaryKind, number> = { weekly: 370, monthly: 430, yearly: 270 };
const LINE = 16;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** 달리는 속도: 처음에 붙고 끝에서 천천히 멎는다. */
const run = (t: number) => (t < 0.12 ? (t * t * 1.13) / 0.24 : t > 0.9 ? 1 - (1 - t) ** 2 * 5.04 : 0.0678 + (t - 0.12) * 1.13);

/**
 * 첫 애니메이션 "길 따라가기": 선 하나가 하루하루(주, 달)를 지나고, 물러나면 지나온 길 전체가 보이고,
 * 그 선이 굵어져 화면을 채운다. 채운 색이 제목 장면의 배경이라 그대로 이어진다.
 * 매 프레임 바뀌는 값은 React 를 거치지 않고 DOM 에 바로 쓴다.
 */
export function RecapOpening({ kind, stops, known, onDone }: { kind: SummaryKind; stops: OpeningStop[]; known: boolean; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const done = useLatestRef(onDone);

  const gap = GAP[kind];
  const n = stops.length;
  const pts = stops.map((_, i) => [i % 2 ? 440 : 160, i * gap] as const);
  let d = `M300 ${-gap * 1.6}`;
  let [px, py] = [300, -gap * 1.6];
  for (const [x, y] of [...pts, [300, n * gap] as const]) {
    const k = (y - py) * 0.55;
    d += `C${px} ${py + k} ${x} ${y - k} ${x} ${y}`;
    [px, py] = [x, y];
  }
  const max = Math.max(1, ...stops.map((s) => s.count));
  const radius = (c: number) => (known && c ? 13 + 13 * Math.sqrt(c / max) : 13);

  useEffect(() => {
    const el = box.current;
    const w = world.current;
    const p = path.current;
    if (!el || !w || !p) return;
    const dots = [...w.querySelectorAll<SVGCircleElement>("circle")];
    const names = [...w.querySelectorAll<HTMLElement>(".rcp-st")];
    const total = p.getTotalLength();
    // 점마다 선이 닿는 길이. y 는 길이를 따라 늘기만 하므로 반씩 좁혀 찾는다.
    const at = dots.map((_, i) => {
      let [lo, hi] = [0, total];
      for (let q = 0; q < 22; q += 1) {
        const m = (lo + hi) / 2;
        if (p.getPointAtLength(m).y < i * gap) lo = m;
        else hi = m;
      }
      return lo;
    });
    const seen = new Set<number>();
    const camera = (y: number, k: number) => {
      const u = w.offsetWidth / 600 || 1;
      w.style.transform = `translate(${el.clientWidth / 2 - 300 * k * u}px, ${el.clientHeight / 2 - y * k * u}px) scale(${k})`;
    };
    p.style.strokeDasharray = `${total} ${total}`;

    const runMs = kind === "yearly" ? 3600 : 3000;
    let y0 = 0;
    let raf = 0;
    let t0 = 0;
    const frame = (now: number) => {
      t0 ||= now;
      const t = now - t0;
      const unit = w.offsetWidth / 600 || 1;
      if (t < runMs) {
        const l = mix(gap * 0.9, total, run(t / runMs));
        p.style.strokeDashoffset = String(total - l);
        y0 = p.getPointAtLength(l).y - 70;
        camera(y0, 1);
        at.forEach((v, i) => {
          if (l <= v - 30 || seen.has(i)) return;
          seen.add(i);
          dots[i].classList.add("on");
          names[i].classList.add("on");
        });
      } else {
        const viewH = el.clientHeight / unit;
        const k1 = Math.min(1, (viewH * 0.867) / ((n + 1) * gap));
        const mid = ((n - 0.6) * gap) / 2;
        const back = t - runMs;
        if (back < 720) {
          const q = ease(back / 720);
          const k = 1 / mix(1, 1 / k1, q);
          camera(k1 === 1 ? mix(y0, mid, q) : mix(y0, mid, (1 / k - 1) / (1 / k1 - 1)), k);
          p.style.strokeDashoffset = "0";
          p.style.strokeWidth = String(mix(LINE, 9 / k, q));
        } else if (back > 980) {
          w.classList.add("fade");
          const q = Math.min(1, (back - 980) / 680) ** 3;
          camera(mid, k1);
          p.style.strokeDasharray = "none";
          p.style.strokeWidth = String(mix(9 / k1, (1.4 * el.clientWidth) / unit / k1, q));
          if (q === 1) {
            done.current();
            return;
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [kind, n, gap, done]);

  return (
    <div className="rcp-op" ref={box} aria-hidden="true">
      <div className="rcp-wd" ref={world}>
        <svg viewBox="0 0 600 600">
          <path ref={path} d={d} />
          {pts.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={radius(stops[i].count)} className={known && !stops[i].count ? "z" : undefined} />
          ))}
        </svg>
        {stops.map((s, i) => (
          <div key={i} className={`rcp-st${i % 2 ? " r" : ""}`} style={{ top: `calc(${pts[i][1]} * var(--u))` }}>
            <b>{s.label}</b>
            <p>{s.title}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
