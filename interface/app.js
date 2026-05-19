/**
 * app.js — AI PAYE Chatbot Web Interface
 * Vanilla JS only. Zero frameworks. Single POST to n8n webhook.
 * Target: < 20KB.
 */

// ── CONFIG ────────────────────────────────────────────────────────────────
// TODO: Replace with your actual n8n webhook URL after VPS deployment
const WEBHOOK_URL = 'https://your-domain.com/webhook/paye-chat';

const QUICK_CHIPS = {
  en:    ['How much PAYE on KES 50,000?', 'What is SHIF?', 'Explain the Housing Levy', 'What are NSSF Phase 3 rates?'],
  sw:    ['Nitalipa kodi ngapi kwa 50,000?', 'SHIF ni nini?', 'Ushuru wa nyumba unafanyaje?', 'Viwango vya NSSF Phase 3'],
  sheng: ['Nitalipa ngapi kwa chapaa ya 50k?', 'SHIF inakaa aje?', 'Housing Levy ni nini?', 'NSSF Phase 3 inafanyaje?'],
};

const PLACEHOLDERS = {
  en:    'Ask about your PAYE tax…',
  sw:    'Uliza kuhusu kodi yako ya PAYE…',
  sheng: 'Uliza kuhusu ushuru wako…',
};

const WELCOME = {
  en:    { title: 'Hello! I\'m your PAYE Tax Assistant 👋', body: 'Ask me anything about PAYE, NSSF, SHIF, or the Affordable Housing Levy. I reply in English, Kiswahili, or Sheng.' },
  sw:    { title: 'Habari! Mimi ni Msaidizi wako wa Kodi ya PAYE 👋', body: 'Niulize chochote kuhusu PAYE, NSSF, SHIF, au Ushuru wa Nyumba. Najibu kwa Kiswahili, Kingereza, au Sheng.' },
  sheng: { title: 'Niaje! Mimi ni Chatbot ya Kodi 👋', body: 'Niulize hesabu ya ushuru wako, NSSF, SHIF, au Housing Levy. Najibu kwa Sheng, Kiswahili, ama Kingereza.' },
};

// ── STATE ─────────────────────────────────────────────────────────────────
let currentLang   = 'en';
let isWaiting     = false;

// ── DOM REFS ──────────────────────────────────────────────────────────────
const chatWindow  = document.getElementById('chat-window');
const userInput   = document.getElementById('user-input');
const sendBtn     = document.getElementById('send-btn');

// ── FONT LOADING (one small external request) ─────────────────────────────
(function loadFont() {
  const link = document.createElement('link');
  link.rel  = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
  document.head.appendChild(link);
})();

// ── SESSION ID ────────────────────────────────────────────────────────────
function getOrCreateSessionId() {
  let id = localStorage.getItem('paye_session_id');
  if (!id) {
    id = 'web-' + Math.random().toString(36).slice(2, 11);
    localStorage.setItem('paye_session_id', id);
  }
  return id;
}

// ── TIMESTAMP ────────────────────────────────────────────────────────────
function now() {
  return new Date().toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
}

// ── RENDER WELCOME ────────────────────────────────────────────────────────
function renderWelcome() {
  // Remove existing welcome card if re-rendering on language switch
  const existing = document.getElementById('welcome-card');
  if (existing) existing.remove();

  const w = WELCOME[currentLang];
  const chips = QUICK_CHIPS[currentLang];

  const card = document.createElement('div');
  card.id = 'welcome-card';
  card.innerHTML = `
    <div class="welcome-icon">🤖</div>
    <h2>${w.title}</h2>
    <p>${w.body}</p>
    <div class="quick-chips">
      ${chips.map(c => `<button class="chip">${c}</button>`).join('')}
    </div>
  `;

  card.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      userInput.value = btn.textContent;
      sendMessage();
    });
  });

  chatWindow.appendChild(card);
}

// ── ADD MESSAGE BUBBLE ────────────────────────────────────────────────────
function addMessage(text, role, isError = false) {
  // Remove welcome card on first real message
  const welcomeCard = document.getElementById('welcome-card');
  if (welcomeCard) welcomeCard.remove();

  const msg = document.createElement('div');
  msg.className = `message ${role}${isError ? ' error' : ''}`;

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text; // textContent — safe against XSS

  const ts = document.createElement('div');
  ts.className = 'timestamp';
  ts.textContent = now();

  msg.appendChild(bubble);
  msg.appendChild(ts);
  chatWindow.appendChild(msg);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

// ── TYPING INDICATOR ──────────────────────────────────────────────────────
let typingEl = null;

function showTyping() {
  typingEl = document.createElement('div');
  typingEl.id = 'typing-indicator';
  typingEl.className = 'visible';
  typingEl.innerHTML = '<span></span><span></span><span></span>';
  chatWindow.appendChild(typingEl);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

function hideTyping() {
  if (typingEl) { typingEl.remove(); typingEl = null; }
}

// ── SEND MESSAGE ──────────────────────────────────────────────────────────
async function sendMessage() {
  const text = userInput.value.trim();
  if (!text || isWaiting) return;

  isWaiting = true;
  sendBtn.disabled = true;
  userInput.value = '';
  userInput.disabled = true;

  addMessage(text, 'user');
  showTyping();

  try {
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message:    text,
        language:   currentLang,
        session_id: getOrCreateSessionId(),
      }),
    });

    hideTyping();

    if (!res.ok) throw new Error(`Server error: ${res.status}`);

    const data = await res.json();
    const reply = data.reply ?? 'I received your message but the response was empty. Please try again.';
    addMessage(reply, 'bot');

  } catch (err) {
    hideTyping();
    const errMsg = err.message.includes('Failed to fetch')
      ? 'Could not reach the server. Please check your connection and try again.'
      : `Something went wrong: ${err.message}`;
    addMessage(errMsg, 'bot', true);
  } finally {
    isWaiting = false;
    sendBtn.disabled = false;
    userInput.disabled = false;
    userInput.focus();
  }
}

// ── LANGUAGE SWITCH ───────────────────────────────────────────────────────
document.querySelectorAll('.lang-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.lang === currentLang) return;

    document.querySelector('.lang-btn.active')?.classList.remove('active');
    document.querySelectorAll('.lang-btn').forEach(b => b.setAttribute('aria-pressed', 'false'));
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    currentLang = btn.dataset.lang;

    userInput.placeholder = PLACEHOLDERS[currentLang];
    renderWelcome();
  });
});

// ── SEND ON ENTER ─────────────────────────────────────────────────────────
userInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// ── ENABLE/DISABLE SEND BUTTON ────────────────────────────────────────────
userInput.addEventListener('input', () => {
  sendBtn.disabled = userInput.value.trim().length === 0 || isWaiting;
});

// ── SEND BUTTON CLICK ─────────────────────────────────────────────────────
sendBtn.addEventListener('click', sendMessage);

// ── INIT ──────────────────────────────────────────────────────────────────
userInput.placeholder = PLACEHOLDERS[currentLang];
renderWelcome();
