// The 3D machine is a bonus: if a browser cannot draw it, show its picture instead.
// Same if the graphics chip drops it later, which would leave a white box over the text.
const canvas = document.querySelector('#machine');
const flat = () => {
  const img = new Image();
  img.src = 'machine.webp'; img.alt = canvas.getAttribute('aria-label'); img.className = 'flat';
  canvas.replaceWith(img);
};
canvas.addEventListener('webglcontextlost', flat);
import('./main.js?v=4').catch(flat);

// On a phone, open the visitor's own mail app with my address filled in. The Gmail web page only shows them their inbox.
if (matchMedia('(hover: none) and (pointer: coarse)').matches) {
  const mail = document.querySelector('.mail a');
  mail.href = 'mailto:jaedenpierre12@gmail.com'; mail.removeAttribute('target');
}

// Copy email: for anyone who does not use Gmail in the browser
const copy = document.querySelector('#copy');
if (navigator.clipboard) {
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(document.querySelector('.mail a').textContent.trim()); copy.textContent = 'Copied'; }
    catch { copy.textContent = 'Could not copy'; }
    setTimeout(() => { copy.textContent = 'Copy email'; }, 2500);
  });
}
