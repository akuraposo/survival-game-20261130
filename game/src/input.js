// Keyboard and mouse, nothing else: WASD or arrows to walk, mouse to gather,
// fight and place, number keys to pick a build, Q/E to eat, M to mute, P to
// pause, Enter to start. The game reads this file's state, never the DOM.
export const ACTION_START = 'start';
export const ACTION_PAUSE = 'pause';
export const ACTION_GATHER = 'gather';
export const ACTION_SWING = 'swing';

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 0, // canvas CSS pixels
    mouseY: 0,
    mouseDown: false,
    clicked: false, // consumed by the game loop each frame
    rightClicked: false,
    pressed: new Set(), // keys pressed since last frame (edge-triggered)
  };

  function keyName(e) {
    const k = e.key.toLowerCase();
    if (k === ' ') return 'space';
    return k;
  }

  function onKeyDown(e) {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) state.pressed.add(k);
    keys.add(k);
  }

  function onKeyUp(e) {
    keys.delete(keyName(e));
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - rect.left;
    state.mouseY = e.clientY - rect.top;
  }

  function onMouseDown(e) {
    onMouseMove(e);
    if (e.button === 2) {
      state.rightClicked = true;
      return;
    }
    state.mouseDown = true;
    state.clicked = true;
  }

  function onMouseUp(e) {
    if (e.button !== 2) state.mouseDown = false;
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function onBlur() {
    keys.clear();
    state.mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', onBlur);

  function moveVector() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    return { x, y };
  }

  function wasPressed(key) {
    return state.pressed.has(key);
  }

  function endFrame() {
    state.pressed.clear();
    state.clicked = false;
    state.rightClicked = false;
  }

  return { keys, state, moveVector, wasPressed, endFrame };
}
