/* ResumeHub chat assistant widget.
   Uses the server's AI assistant (Claude) when it is set up, otherwise a built-in FAQ bot. */
{
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Tiny, safe formatter: escapes first, then **bold**, `code`, "- " bullets and line breaks.
function format(t) {
  const lines = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').split('\n');
  let html = '', inList = false;
  for (const l of lines) {
    const m = l.match(/^\s*(?:[-•*]|\d+\.)\s+(.*)/);
    if (m) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${m[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    html += l.trim() ? `<p>${l}</p>` : '';
  }
  return html + (inList ? '</ul>' : '');
}

/* ---------- Built-in FAQ bot (no AI needed) ---------- */
const FAQ = [
  [/\bats\b|applicant tracking|robot|scan|parse/i, 'An **ATS** (applicant tracking system) reads your resume before a person does. To pass it:\n- Use standard headings: Experience, Education, Skills\n- Copy exact keywords from the job ad\n- Keep a single-column layout with no tables, icons or text boxes\n- Send a .docx or text-based PDF\nTry the ATS checker on the home page to compare your resume with a job ad.'],
  [/summary|objective|profile|about me/i, 'A strong summary is 2 to 3 sentences:\n- **Who you are:** "Marketing graduate with 2 internships"\n- **Your best proof:** "grew a club Instagram 5x in one term"\n- **What you want:** "seeking an entry-level content role"\nIn the builder, the summary step has a "Write a draft for me" button.'],
  [/bullet|achiev|accomplish|responsib|duties|describe.*(job|work)|experience section/i, 'Use this formula for every bullet: **action verb + what you did + result with a number**.\n- Weak: "Responsible for social media"\n- Strong: "Grew Instagram followers 60% in 3 months by posting daily reels"\nNo exact number? Estimate honestly: how many people, how often, how much time saved.'],
  [/no experience|first job|fresher|fresh graduate|student|internship|without experience/i, 'No work history yet? You still have plenty to show:\n- **Projects:** class, personal or hackathon projects\n- **Education:** coursework, GPA (if 3.5+), honours\n- **Activities:** clubs, societies, volunteering, events you organised\n- **Part-time work:** tutoring, retail and freelance all count\nPick "Student or recent graduate" in the builder and education and projects will go first.'],
  [/photo|picture|pic|image|headshot/i, 'Whether to add a photo depends on the country:\n- **Usually expected:** Pakistan, much of the Middle East and parts of Europe and Asia\n- **Leave it out:** USA, UK, Canada and Australia, where it can lead to bias concerns\nIf you add one, use a clear, professional headshot with a plain background. You can add or remove it in the builder\'s Contact section.'],
  [/long|length|page|how many pages/i, 'Keep it to **one page** if you are a student or have under about 5 years of experience. Two pages is fine for experienced professionals. Cut anything older than 10 to 15 years unless it is highly relevant.'],
  [/cover letter/i, 'A cover letter in four short paragraphs:\n- **Hook:** the role, and one line on why you fit\n- **Proof:** one or two results that match the job ad\n- **Fit:** why this company in particular\n- **Close:** thank them and ask for a conversation\nKeep it under 300 words.'],
  [/interview|star method|tell me about yourself/i, 'For interview stories, use the **STAR** method:\n- **Situation:** set the scene in one sentence\n- **Task:** what you had to achieve\n- **Action:** what *you* did\n- **Result:** the outcome, ideally with a number\nPrepare 4 to 5 stories you can adapt to different questions.'],
  [/skill/i, 'List 6 to 12 skills that match the job ad, using the same names it uses (for example "Microsoft Excel", not "spreadsheets"). Put hard skills (tools, languages) first. Skip star ratings and skill bars: ATS software cannot read them.'],
  [/gap|break|unemploy/i, 'Gaps are common. Keep it short and honest:\n- Show month and year on your dates\n- Add a one-line entry if it helps, such as "Career break: caregiving" or "Full-time study: Data Analytics course"\n- Mention any courses, freelance work or volunteering from that time'],
  [/linkedin/i, 'Make your LinkedIn match your resume:\n- Clear headshot and a headline naming your target role\n- An About section based on your summary\n- A custom URL like linkedin.com/in/yourname\nAdd the link in the builder\'s Contact section.'],
  [/template|design|format|font/i, 'All four ResumeHub templates are single-column and ATS-friendly. **Classic** suits law, finance and government. **Modern** suits marketing and tech. **Minimal** suits experienced candidates. **Student** fits projects and coursework on one page. You can switch any time from the preview.'],
  [/email|send|pdf|download/i, 'When you finish the builder, the last screen lets you **download the PDF** or **email it to yourself**. Your draft is saved automatically, so you can come back later.'],
  [/hi\b|hello|salam|hey/i, 'Hi! Ask me anything about resumes, ATS, cover letters or interviews.']
];
function faqAnswer(q) {
  const hit = FAQ.find(([re]) => re.test(q));
  return hit ? hit[1] : "I'm the built-in helper, so I know the basics: ATS, summaries, bullet points, skills, resume length, photos, cover letters, interviews, gaps and LinkedIn. Try asking about one of those.";
}

/* ---------- Widget ---------- */
const SUGGEST = ['How do I beat the ATS?', 'Improve my summary', 'I have no experience', 'Should I add a photo?'];
const root = document.createElement('div');
root.className = 'rh-chat';
root.innerHTML = `
  <button class="rh-chat-fab" id="chatFab" aria-expanded="false" aria-controls="chatPanel">Ask a career question</button>
  <section class="rh-chat-panel" id="chatPanel" hidden aria-label="Career assistant">
    <header><div><b>Career assistant</b><span id="chatMode">Checking…</span></div><button type="button" id="chatClose" aria-label="Close chat">×</button></header>
    <div class="rh-chat-log" id="chatLog" aria-live="polite"></div>
    <div class="rh-chat-sugg" id="chatSugg">${SUGGEST.map(s => `<button type="button">${s}</button>`).join('')}</div>
    <form id="chatForm"><textarea id="chatInput" rows="1" placeholder="Ask about resumes, ATS, interviews…" aria-label="Your question"></textarea><button class="btn primary" type="submit" id="chatSend">Send</button></form>
  </section>`;
document.body.append(root);

const $ = id => document.getElementById(id);
const log = $('chatLog');
let history = [], mode = null, busy = false;
try { history = JSON.parse(sessionStorage.getItem('rh-chat') || '[]'); } catch {}

function bubble(role, text) {
  const d = document.createElement('div');
  d.className = 'msg ' + role;
  d.innerHTML = format(text);
  log.append(d); log.scrollTop = log.scrollHeight;
  return d;
}
function redraw() {
  log.innerHTML = '';
  bubble('bot', "Hi! I can help with your resume, ATS, cover letters and interviews. What would you like to work on?");
  history.forEach(m => bubble(m.role === 'user' ? 'user' : 'bot', m.content));
  $('chatSugg').hidden = history.length > 0;
}
function persist() { try { sessionStorage.setItem('rh-chat', JSON.stringify(history.slice(-30))); } catch {} }

async function detectMode() {
  if (mode) return mode;
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 3000);
    const r = await fetch('/api/health', { signal: ctl.signal });
    mode = r.ok && (await r.json()).chat === 'ai' ? 'ai' : 'basic';
  } catch { mode = 'basic'; }
  $('chatMode').textContent = mode === 'ai' ? 'AI assistant' : 'Quick answers';
  return mode;
}

async function ask(q) {
  q = q.trim(); if (!q || busy) return;
  busy = true; $('chatSend').disabled = true; $('chatSugg').hidden = true;
  history.push({ role: 'user', content: q }); bubble('user', q);
  const out = bubble('bot typing', '…');
  let text = '';
  try {
    if ((await detectMode()) === 'ai') {
      const resume = window.RH?.loadDraft()?.resume || null;
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: history, resume }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The assistant is unavailable.');
      const reader = res.body.getReader(), dec = new TextDecoder();
      out.classList.remove('typing');
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        out.innerHTML = format(text); log.scrollTop = log.scrollHeight;
      }
    } else {
      await new Promise(r => setTimeout(r, 350));
      text = faqAnswer(q);
    }
  } catch (e) {
    text = e.message + ' Here is a quick answer instead:\n\n' + faqAnswer(q);
  }
  out.classList.remove('typing'); out.innerHTML = format(text);
  history.push({ role: 'assistant', content: text }); persist();
  log.scrollTop = log.scrollHeight;
  busy = false; $('chatSend').disabled = false;
}

function open(v) {
  $('chatPanel').hidden = !v; $('chatFab').setAttribute('aria-expanded', v);
  root.classList.toggle('open', v);
  if (v) { detectMode(); if (!log.children.length) redraw(); $('chatInput').focus(); }
}
$('chatFab').addEventListener('click', () => open($('chatPanel').hidden));
$('chatClose').addEventListener('click', () => open(false));
$('chatSugg').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') ask(e.target.textContent); });
$('chatForm').addEventListener('submit', e => { e.preventDefault(); const v = $('chatInput').value; $('chatInput').value = ''; ask(v); });
$('chatInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('chatForm').requestSubmit(); } });
$('chatInput').addEventListener('input', e => { e.target.style.height = 'auto'; e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px'; });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('chatPanel').hidden) open(false); });
}
