const form = document.querySelector('#response');
const envelope = document.querySelector('.envelope');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function updateQuestions() {
  const attending = form.elements.attending.value === 'yes';
  const specify = attending && form.elements.allergies.value === 'yes';
  for (const row of form.querySelectorAll('[data-attendee]')) {
    row.hidden = !attending;
    if (row instanceof HTMLFieldSetElement) row.disabled = !attending;
  }
  form.elements.song.disabled = !attending;
  form.elements.details.disabled = !specify;
  form.elements.details.parentElement.hidden = !specify;
}

// The future Worker adapter can listen for this event. Nothing is stored or sent yet.
form.addEventListener('change', ({ target }) => {
  updateQuestions();
  form.dispatchEvent(new CustomEvent('rsvp:change', {
    bubbles: true,
    detail: {
      field: target.name,
      answers: Object.fromEntries(new FormData(form)),
    },
  }));
});
form.addEventListener('submit', event => event.preventDefault());
window.addEventListener('pageshow', updateQuestions);
updateQuestions();

// The flap clears the opening before the letter emerges. Scrolling up reverses it.
function ease(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function drawEnvelope() {
  const { top, height } = envelope.parentElement.getBoundingClientRect();
  // Hold the pocket in view while the flap opens, then release it into normal scroll.
  const end = Math.max(innerHeight * 0.02, (innerHeight - height) / 2);
  const progress = reducedMotion.matches ? 1 :
    Math.max(0, Math.min(1, 1 - (top - end) / (height * 0.55)));
  envelope.style.translate = '0 ' + (progress - 1) * 0.53 * height + 'px';
  const flap = ease(progress / 0.4);
  const letter = ease((progress - 0.32) / 0.68);
  envelope.style.setProperty('--fold', (-180 * (1 - flap)) + 'deg');
  envelope.style.setProperty('--depth', flap < 0.5 ? 3 : 0);
  envelope.style.setProperty('--offset', (1 - letter) * 73 + '%');
}

let frame;
function queueEnvelope() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    drawEnvelope();
  });
}
window.addEventListener('scroll', queueEnvelope, { passive: true });
window.addEventListener('resize', queueEnvelope);
window.addEventListener('pageshow', queueEnvelope);
reducedMotion.addEventListener('change', queueEnvelope);
drawEnvelope();

const heart = document.querySelector('#heart');
const images = Array.from({ length: 36 }, (_, i) =>
  './lib/image-heart/img/' + String(i).padStart(2, '0') + '.jpg'
);

async function startHeart() {
  const options = {
    images, count: 60, size: 0.3, globe: 0.93, curve: 1,
    speed: -0.04, sens: 0.5, lift: 0.4,
    background: '#e9dcd4', transparent: true,
  };
  try {
    const { createImageHeart } = await import('./lib/image-heart/image-heart.js');
    createImageHeart(heart, options);
  } catch {
    const { createCssHeart } = await import('./lib/image-heart/css-heart.js');
    createCssHeart(heart, options);
  }
}

const observer = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) {
    observer.disconnect();
    startHeart();
  }
}, { rootMargin: '75% 0px' });
observer.observe(heart);
