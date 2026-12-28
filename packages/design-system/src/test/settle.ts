const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve))));

export async function settle(): Promise<void> {
  const deadline = performance.now() + 3000;
  for (let still = 0; still < 3 && performance.now() < deadline; ) {
    await frames();
    const running = document
      .getAnimations()
      .filter((animation) => animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity));
    const entering = document.querySelector('dialog[open]:not([data-entered]), [data-todae-entering]') !== null;
    if (running.length === 0 && !entering) {
      still += 1;
      continue;
    }
    still = 0;
    await Promise.race([Promise.allSettled(running.map((animation) => animation.finished)), new Promise((resolve) => setTimeout(resolve, 500))]);
  }
}
