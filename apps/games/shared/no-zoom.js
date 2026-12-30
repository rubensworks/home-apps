// iPhone Safari ignores user-scalable=no, so pinch zoom is blocked here.
// Double-tap zoom is turned off by touch-action: manipulation in the CSS.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault());
}
