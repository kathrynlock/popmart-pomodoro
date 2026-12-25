// Browsers slow a hidden tab's own timers to one a minute. A worker's timers keep running.
setInterval(() => postMessage(null), 1000);
