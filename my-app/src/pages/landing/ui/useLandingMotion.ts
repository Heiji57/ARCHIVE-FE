import { useEffect, useRef, useState, type RefObject } from "react"

/** 랜딩 공용 연출 훅. 움직임은 CSS(transform/opacity)가 맡고, 여기서는 상태(class, 보임 여부)만 정한다. */

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)"

/**
 * 요소가 `threshold` 이상 보이는가. `isIntersecting` 은 1px 만 걸쳐도 참이라 직접 잰다.
 * 화면보다 긴 요소(모바일 섹션)도 잡히도록 "요소와 화면 중 짧은 쪽" 대비 보이는 높이로 본다.
 */
export function isShown(e: IntersectionObserverEntry, threshold: number): boolean {
  if (!e.isIntersecting) return false
  const view = e.rootBounds?.height ?? window.innerHeight
  const base = Math.min(e.boundingClientRect.height, view)
  return base > 0 && e.intersectionRect.height >= base * threshold - 1
}

/** isShown 이 바뀌는 순간을 놓치지 않도록 촘촘히 콜백을 받는다. */
export const SHOWN_STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]

/** 움직임 줄이기 설정 여부(설정이 바뀌면 따라간다). */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() =>
    typeof window !== "undefined" && window.matchMedia(REDUCE_QUERY).matches,
  )
  useEffect(() => {
    const mq = window.matchMedia(REDUCE_QUERY)
    const on = () => setReduce(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])
  return reduce
}

/**
 * 섹션이 화면에 처음 들어오면 `is-on` 을 붙인다(한 번만). CSS 의 등장 효과가 이 class 를 본다.
 * `immediate` 면 처음부터 켠다(첫 화면).
 */
export function useScreenOn<T extends HTMLElement>(immediate = false): RefObject<T | null> {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (immediate) {
      el.classList.add("is-on")
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (isShown(e, 0.45)) {
            e.target.classList.add("is-on")
            io.unobserve(e.target)
          }
        }
      },
      { threshold: SHOWN_STEPS },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [immediate])
  return ref
}

/** 요소가 지금 화면에 `threshold` 이상 보이는지(들어오고 나갈 때마다 바뀐다). */
export function useInView(ref: RefObject<Element | null>, threshold = 0.5): boolean {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(isShown(e, threshold)), { threshold: SHOWN_STEPS })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, threshold])
  return inView
}

/** 음소거 자동 재생을 시도한다. 브라우저가 막으면 조용히 넘어간다. */
export function tryPlay(video: HTMLVideoElement) {
  video.muted = true
  const p = video.play()
  if (p) p.catch(() => {})
}

/** public/landing 의 파일 경로(배포 base 경로를 따른다). */
export const landingAsset = (name: string) => `${import.meta.env.BASE_URL}landing/${name}`
