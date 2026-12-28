/**
 * 서버에 쓰는 요청을 누른 차례대로 하나씩 보낸다.
 * - 줄에 넣을 때의 로그인 세션에서만 보낸다. 로그아웃하거나 계정이 바뀌면 남은 요청은 버린다.
 * - 하나가 실패하면 뒤에 기다리던 요청도 버린다(실패한 결과 위에 이어 쓴 것이라 엉뚱한 대상을 바꿀 수 있다).
 * - 줄이 비면 onIdle 을 부른다. 다시 읽기는 여기서 하므로 느린 읽기가 다음 쓰기를 막지 않는다.
 */
export interface WriteQueue {
  push(run: () => Promise<unknown>, done?: () => void): void;
  busy(): boolean;
  /** 실패했을 때, 줄이 비었을 때 부를 것 */
  listen(h: { onError: (e: unknown) => void; onIdle: () => void }): void;
}

export function createWriteQueue(epoch: () => number): WriteQueue {
  let on: Parameters<WriteQueue["listen"]>[0] | null = null;
  let jobs: Array<{ epoch: number; run: () => Promise<unknown>; done?: () => void }> = [];
  let running = false;
  const drain = async () => {
    running = true;
    let sent = false;
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      if (job.epoch !== epoch()) continue;
      sent = true;
      try {
        await job.run();
        if (job.epoch === epoch()) job.done?.();
      } catch (e) {
        jobs = [];
        if (job.epoch === epoch()) on?.onError(e);
      }
    }
    running = false;
    if (sent) on?.onIdle();
  };
  return {
    push(run, done) {
      jobs.push({ epoch: epoch(), run, done });
      if (!running) void drain();
    },
    busy: () => running,
    listen(h) {
      on = h;
    },
  };
}
