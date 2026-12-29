/** The approved Peekamind interaction skin. Render the reusable artwork into
 * the existing tiny label canvas: no new textures per tap, network, or
 * per-frame canvas work. Only the pedestal still uses existing raster art. */
export const SCENE_UI_ASSETS = {
  pedestal: './assets/ui/card_pedestal.png',
} as const;

export type SceneUiTone = 'normal' | 'selected' | 'wrong' | 'correct' | 'action' | 'disabled' | 'info' | 'coin';
export type SceneUiSkin = keyof typeof SCENE_UI_ASSETS;
interface Asset { image: HTMLImageElement | null; pending: Promise<HTMLImageElement | null> }
const images = new Map<SceneUiSkin, Asset>();

export function sceneUiAsset(kind: SceneUiSkin): Asset {
  const cached = images.get(kind);
  if (cached) return cached;
  const asset: Asset = { image: null, pending: Promise.resolve(null) };
  if (typeof Image !== 'undefined') {
    const image = new Image();
    image.decoding = 'async';
    asset.pending = new Promise(resolve => {
      image.onload = () => { asset.image = image; resolve(image); };
      image.onerror = () => resolve(null);
      image.src = SCENE_UI_ASSETS[kind];
    });
  }
  images.set(kind, asset);
  return asset;
}

type Palette = { edge: string; base: string; rim: string; top: string; bottom: string; ink: string };
const PALETTES: Record<SceneUiTone, Palette> = {
  normal:   { edge:'#30205d', base:'#4b3473', rim:'#ae9469', top:'#fffdf4', bottom:'#f7e1b5', ink:'#251343' },
  selected: { edge:'#a65e06', base:'#d18c10', rim:'#ffbd20', top:'#fff8d5', bottom:'#ffe09a', ink:'#29153e' },
  wrong:    { edge:'#a53529', base:'#c34835', rim:'#f68d76', top:'#fff2dd', bottom:'#ffc3a9', ink:'#561f33' },
  correct:  { edge:'#126b49', base:'#148d58', rim:'#67dba1', top:'#efffe8', bottom:'#b5edb4', ink:'#174a36' },
  action:   { edge:'#254354', base:'#12663d', rim:'#83f4a8', top:'#50e77d', bottom:'#08a851', ink:'#ffffff' },
  disabled: { edge:'#514174', base:'#67558c', rim:'#b4a1dd', top:'#cfc0ed', bottom:'#9f8bc6', ink:'#392c57' },
  info:     { edge:'#30205d', base:'#4b3473', rim:'#ae9469', top:'#fffdf4', bottom:'#f7e1b5', ink:'#251343' },
  coin:     { edge:'#ad6410', base:'#b6750d', rim:'#ffca3b', top:'#fff18a', bottom:'#ffb325', ink:'#342044' },
};

export function sceneAnswerTone(selected: boolean, result?: boolean): SceneUiTone {
  return result === undefined ? selected ? 'selected' : 'normal' : result ? 'correct' : 'wrong';
}

function roundedPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, tail = 0) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  if (tail) {
    g.lineTo(x + w / 2 + 11, y + h);
    g.lineTo(x + w / 2, y + h + tail);
    g.lineTo(x + w / 2 - 11, y + h);
  }
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function gradient(g: CanvasRenderingContext2D, y: number, h: number, top: string, bottom: string) {
  const fill = g.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, top); fill.addColorStop(1, bottom);
  return fill;
}

function checkMark(g: CanvasRenderingContext2D, x: number, y: number, color: string, size = 10, cross = false) {
  g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = size * .43;
  g.beginPath();
  if (cross) {
    g.moveTo(x-size*.6,y-size*.6); g.lineTo(x+size*.6,y+size*.6);
    g.moveTo(x+size*.6,y-size*.6); g.lineTo(x-size*.6,y+size*.6);
  } else {
    g.moveTo(x-size*.72,y); g.lineTo(x-size*.15,y+size*.56); g.lineTo(x+size*.75,y-size*.64);
  }
  g.stroke();
}
function bookIcon(g: CanvasRenderingContext2D, x: number, y: number, ink: string) {
  g.beginPath();
  g.moveTo(x,y-11); g.quadraticCurveTo(x-7,y-16,x-16,y-12);
  g.lineTo(x-16,y+11); g.quadraticCurveTo(x-7,y+7,x,y+13);
  g.quadraticCurveTo(x+7,y+7,x+16,y+11); g.lineTo(x+16,y-12);
  g.quadraticCurveTo(x+7,y-16,x,y-11); g.lineTo(x,y+13);
  g.strokeStyle=ink; g.lineWidth=3.4; g.lineJoin='round'; g.stroke();
}
function coinIcon(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath(); g.arc(x,y+2,15,0,Math.PI*2); g.fillStyle='#b87309'; g.fill();
  g.beginPath(); g.arc(x,y,14,0,Math.PI*2);
  g.fillStyle=gradient(g,y-14,28,'#fff291','#ffba26'); g.fill();
  g.strokeStyle='#c98512'; g.lineWidth=2; g.stroke();
  g.beginPath(); g.arc(x,y,9,0,Math.PI*2); g.strokeStyle='#e49a17'; g.lineWidth=2; g.stroke();
}

/** Wrap by measured text width, preserving short labels' big type. For long
 * labels the complete wording remains available in the 2D dock and readout. */
function fitText(g: CanvasRenderingContext2D, text: string, maxWidth: number, maxHeight: number) {
  const measure = (str: string, size: number) => g.measureText(str)?.width ?? str.length * size * .56;
  for (let size = 48; size >= 24; size -= 2) {
    g.font = `700 ${size}px Fredoka, "Plus Jakarta Sans", system-ui, sans-serif`;
    const words = text.trim().split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const joined = line ? line+' '+word : word;
      if (line && measure(joined,size) > maxWidth) { lines.push(line); line = word; }
      else line = joined;
    }
    if (line) lines.push(line);
    if (lines.length <= 3 && lines.length * size * 1.04 <= maxHeight && lines.every(l => measure(l,size) <= maxWidth)) return { lines, size };
  }
  const size = 24;
  g.font = `700 ${size}px Fredoka, "Plus Jakarta Sans", system-ui, sans-serif`;
  const lines: string[] = [];
  let line = '';
  for (const char of text) {
    if (line && measure(line+char,size) > maxWidth) {
      lines.push(line.trimEnd()); line = '';
      if (lines.length === 2) break;
    }
    line += char;
  }
  if (lines.length < 2) lines.push(line.trim());
  else {
    let last = lines[1];
    while (last && measure(last+'…',size) > maxWidth) last = last.slice(0,-1);
    lines[1] = last+'…';
  }
  return { lines, size };
}

export function paintSceneUiLabel(g: CanvasRenderingContext2D, canvas: HTMLCanvasElement, label: string, tone: SceneUiTone, bubble = true) {
  // All plaques use one 256×112 sprite, with the pointer inside that texture.
  // Keep the entire badge, bevel and tail within its bounds.
  const w = canvas.width, h = canvas.height, p = PALETTES[tone];
  const bodyY = 7, bodyH = bubble ? h - 29 : h - 20;
  const tail = bubble ? 13 : 0;
  const x = 5, width = w-10, radius = tone === 'coin' ? 34 : 21;
  g.clearRect(0,0,w,h);
  roundedPath(g,x,bodyY+5,width,bodyH,radius,tail);
  g.fillStyle=p.base; g.fill(); g.strokeStyle=p.edge; g.lineWidth=4; g.stroke();
  roundedPath(g,x,bodyY,width,bodyH,radius,tail);
  g.fillStyle=gradient(g,bodyY,bodyH,p.top,p.bottom); g.fill();
  g.strokeStyle=p.edge; g.lineWidth=4; g.stroke();
  roundedPath(g,x+5,bodyY+5,width-10,bodyH-10,radius-4);
  g.strokeStyle=p.rim; g.lineWidth=3; g.stroke();
  roundedPath(g,x+9,bodyY+9,width-18,Math.max(9,bodyH*.25),12);
  g.fillStyle='rgba(255,255,255,.30)'; g.fill();

  const status = tone==='selected' || tone==='wrong' || tone==='correct';
  const icon = tone==='action' || tone==='info' || tone==='coin';
  const left = icon ? 46 : 13, right = status ? 44 : 13;
  const centerX = (left + w-right)/2;
  const centerY = bodyY + bodyH/2;
  if (tone==='action') checkMark(g,26,centerY,'#fff',14);
  if (tone==='info') bookIcon(g,27,centerY,p.ink);
  if (tone==='coin') coinIcon(g,26,centerY);
  const fitted = fitText(g,label,w-left-right,bodyH-15);
  g.textAlign='center'; g.textBaseline='middle'; g.fillStyle=p.ink;
  g.lineJoin='round';
  fitted.lines.forEach((line,i)=>{
    const y=centerY+(i-(fitted.lines.length-1)/2)*fitted.size*1.04;
    if (tone==='action') { g.strokeStyle='#12663d'; g.lineWidth=3.3; g.strokeText(line,centerX,y,w-left-right); }
    g.fillText(line,centerX,y,w-left-right);
  });
  if (status) {
    const bx=w-23, by=20;
    g.beginPath(); g.arc(bx,by+3,17,0,Math.PI*2); g.fillStyle=p.base; g.fill();
    g.beginPath(); g.arc(bx,by,17,0,Math.PI*2);
    g.fillStyle=gradient(g,by-17,34,p.top,p.rim); g.fill();
    g.strokeStyle=p.edge; g.lineWidth=3; g.stroke();
    checkMark(g,bx,by,p.ink,11,tone==='wrong');
  }
}
