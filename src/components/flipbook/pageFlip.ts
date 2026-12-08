import type { PageFlip } from 'page-flip';

// page-flip 2.0.7 starts a requestAnimationFrame loop in Render.start() that
// destroy() never cancels, so every destroyed book keeps redrawing detached DOM
// (and holding its page images) forever. The loop calls render() before it
// re-schedules itself, so making render() throw ends it for good.
const STOP_RENDER_LOOP = new Error('page-flip render loop stopped');
let suppressorInstalled = false;

const installStopSuppressor = () => {
  if (suppressorInstalled) return;
  suppressorInstalled = true;
  window.addEventListener('error', (event) => {
    if (event.error === STOP_RENDER_LOOP) event.preventDefault();
  });
};

export function destroyPageFlip(pageFlip: PageFlip) {
  installStopSuppressor();
  const render = pageFlip.getRender() as { render?: (timer: number) => void } | undefined;
  if (render) {
    render.render = () => {
      throw STOP_RENDER_LOOP;
    };
  }
  try {
    pageFlip.destroy();
  } catch {
    /* already destroyed */
  }
}
