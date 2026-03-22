// Triones / HappyLighting UUIDs
const TRIONES_SERVICE_UUID = '0000ffd5-0000-1000-8000-00805f9b34fb';
const TRIONES_CHAR_UUID    = '0000ffd9-0000-1000-8000-00805f9b34fb';

let device = null;
let server = null;
let trionesChar = null;

const statusEl = document.getElementById('status');
const connectBtn = document.getElementById('connect');
const disconnectBtn = document.getElementById('disconnect');
const onBtn = document.getElementById('on');
const offBtn = document.getElementById('off');
const colorInput = document.getElementById('color');
const setColorBtn = document.getElementById('setColor');
const brightnessInput = document.getElementById('brightness');
const brightnessValue = document.getElementById('brightnessValue');

let currentColor = { r: 255, g: 0, b: 0 };
let currentBrightness = 1.0;

// --- UI helpers ---

function log(msg) {
  console.log(msg);
  statusEl.textContent = msg;
}

function enableControls(connected) {
  disconnectBtn.disabled = !connected;
  onBtn.disabled = !connected;
  offBtn.disabled = !connected;
  colorInput.disabled = !connected;
  setColorBtn.disabled = !connected;
  brightnessInput.disabled = !connected;
}

function hexToRgb(hex) {
  const v = hex.replace('#', '');
  const r = parseInt(v.substring(0, 2), 16);
  const g = parseInt(v.substring(2, 4), 16);
  const b = parseInt(v.substring(4, 6), 16);
  return { r, g, b };
}

function applyBrightness(color, brightness) {
  const b = Math.max(0, Math.min(1, brightness));
  return {
    r: Math.round(color.r * b),
    g: Math.round(color.g * b),
    b: Math.round(color.b * b),
  };
}

// --- BLE helpers ---

async function sendCommand(bytes) {
  if (!trionesChar) {
    throw new Error('Not connected to characteristic');
  }
  const data = new Uint8Array(bytes);
  log(
    'Sending: ' +
      Array.from(data)
        .map(b => b.toString(16).padStart(2, '0'))
        .join(' ')
  );
  await trionesChar.writeValue(data);
}

// Power
async function powerOn() {
  await sendCommand([0xCC, 0x23, 0x33]);
}

async function powerOff() {
  await sendCommand([0xCC, 0x24, 0x33]);
}

// Color via 0x56 protocol: 56 R G B 00 F0 AA
async function setColor(r, g, b) {
  currentColor = { r, g, b };
  const scaled = applyBrightness(currentColor, currentBrightness);
  const cmd = [0x56, scaled.r, scaled.g, scaled.b, 0x00, 0xF0, 0xAA];
  await sendCommand(cmd);
}

async function updateBrightness(brightness) {
  currentBrightness = brightness;
  const scaled = applyBrightness(currentColor, currentBrightness);
  const cmd = [0x56, scaled.r, scaled.g, scaled.b, 0x00, 0xF0, 0xAA];
  await sendCommand(cmd);
}

// --- Connection flow ---

async function connect() {
  try {
    if (!navigator.bluetooth) {
      log('Web Bluetooth not supported in this browser.');
      return;
    }

    log('Requesting device...');
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [TRIONES_SERVICE_UUID],
      // If your light advertises a known prefix, you can narrow it:
      // filters: [{ namePrefix: 'Triones' }]
    });

    device.addEventListener('gattserverdisconnected', onDisconnected);

    log('Connecting to GATT server...');
    server = await device.gatt.connect();

    log('Getting service...');
    const service = await server.getPrimaryService(TRIONES_SERVICE_UUID);

    log('Getting characteristic...');
    trionesChar = await service.getCharacteristic(TRIONES_CHAR_UUID);

    log('Connected.');
    enableControls(true);
  } catch (err) {
    console.error(err);
    log('Error: ' + err.message);
  }
}

async function disconnect() {
  try {
    if (device && device.gatt.connected) {
      log('Disconnecting...');
      device.gatt.disconnect();
    }
  } catch (e) {
    console.error(e);
  }
}

function onDisconnected() {
  log('Disconnected.');
  enableControls(false);
}

// --- Wire UI events ---

connectBtn.addEventListener('click', () => {
  connect();
});

disconnectBtn.addEventListener('click', () => {
  disconnect();
});

onBtn.addEventListener('click', async () => {
  try {
    await powerOn();
    log('Power on sent.');
  } catch (e) {
    log('Error: ' + e.message);
  }
});

offBtn.addEventListener('click', async () => {
  try {
    await powerOff();
    log('Power off sent.');
  } catch (e) {
    log('Error: ' + e.message);
  }
});

colorInput.addEventListener('input', () => {
  const { r, g, b } = hexToRgb(colorInput.value);
  currentColor = { r, g, b };
});

setColorBtn.addEventListener('click', async () => {
  const { r, g, b } = currentColor;
  try {
    await setColor(r, g, b);
    log(`Color set to rgb(${r}, ${g}, ${b}).`);
  } catch (e) {
    log('Error: ' + e.message);
  }
});

brightnessInput.addEventListener('input', async () => {
  const value = parseInt(brightnessInput.value, 10);
  brightnessValue.textContent = value + '%';
  const factor = value / 100;
  if (!trionesChar) return;
  try {
    await updateBrightness(factor);
    log('Brightness updated.');
  } catch (e) {
    log('Error: ' + e.message);
  }
});
