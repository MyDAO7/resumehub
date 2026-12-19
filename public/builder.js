/* ResumeHub guided builder: one question at a time, live preview, autosave to the server. */
{
const { esc, TEMPLATES, EMPTY, SAMPLE } = window.RH;
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const isEmail = v => /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i.test(String(v).trim());
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/* ---------------- Content ---------------- */
const LEVELS = [
  ['student', 'Student or recent graduate', 'Still studying, or graduated in the last year or two.'],
  ['early', 'Early career', 'Up to about 3 years of work experience.'],
  ['experienced', 'Experienced professional', 'More than 3 years in your field.'],
  ['changer', 'Changing careers', 'Moving into a new field from a different one.']
];

const SKILL_MAP = [
  [/develop|software|engineer|program|web|front|back|full.?stack|devops|mobile|app/i, ['Python', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'Git', 'REST APIs', 'Docker', 'AWS', 'Unit testing', 'Agile']],
  [/data|analy|scien|machine|ml|ai\b|bi\b/i, ['Excel', 'SQL', 'Python', 'pandas', 'Tableau', 'Power BI', 'Statistics', 'Data visualisation', 'Data cleaning', 'A/B testing']],
  [/market|social|content|brand|seo|digital|communic|pr\b/i, ['SEO', 'Google Analytics', 'Social media marketing', 'Copywriting', 'Canva', 'Email marketing', 'Content strategy', 'Meta Ads', 'HubSpot']],
  [/design|ux|ui|graphic|creative|art/i, ['Figma', 'Adobe Photoshop', 'Adobe Illustrator', 'User research', 'Wireframing', 'Prototyping', 'Typography', 'Design systems']],
  [/financ|account|audit|bank|tax|invest/i, ['Excel', 'Financial modelling', 'QuickBooks', 'Budgeting', 'Forecasting', 'Reconciliation', 'IFRS', 'Financial reporting']],
  [/sales|business|customer|account manag|retail|support/i, ['CRM (Salesforce)', 'Negotiation', 'Lead generation', 'Customer service', 'Account management', 'Presentations', 'Upselling']],
  [/teach|tutor|educat|instruct|train/i, ['Lesson planning', 'Classroom management', 'Curriculum design', 'Google Classroom', 'Assessment', 'Mentoring']],
  [/nurs|health|medic|clinic|pharm|care/i, ['Patient care', 'EHR systems', 'CPR/BLS', 'Infection control', 'Medication administration', 'Patient education']],
  [/hr|human res|recruit|talent|people/i, ['Recruiting', 'Onboarding', 'HRIS', 'Employee relations', 'Interviewing', 'Payroll']]
];
const SOFT = ['Communication', 'Teamwork', 'Problem solving', 'Time management', 'Leadership', 'Microsoft Office', 'Attention to detail', 'Adaptability'];
const LANGS = ['English', 'Urdu', 'Punjabi', 'Arabic', 'Hindi', 'Spanish', 'French', 'German', 'Mandarin'];
const VERBS = ['Led', 'Built', 'Created', 'Improved', 'Increased', 'Reduced', 'Managed', 'Organised', 'Designed', 'Analysed', 'Launched', 'Trained'];
const WEAK = /^(responsible for|helped|worked on|assisted|duties|in charge of|tasked with|involved in|participated)/i;

const ENTRY_FIELDS = {
  education: {
    label: 'Education', blank: { degree: '', school: '', start: '', end: '', gpa: '', details: '' }, need: ['degree', 'school'],
    fields: [['degree', 'Degree or qualification', 'B.S. Computer Science'], ['school', 'School or university', 'State University'], ['start', 'Start year', '2023', 'half'], ['end', 'End year (or expected)', '2027', 'half'], ['gpa', 'GPA (only if 3.5+ or asked)', '3.7', 'half'], ['details', 'Honours or key coursework', "Dean's List, Data Structures", 'half']]
  },
  experience: {
    label: 'Job', blank: { title: '', company: '', location: '', start: '', end: '', current: false, bullets: [] }, need: ['title', 'company'],
    fields: [['title', 'Job title', 'Marketing Intern'], ['company', 'Company or organisation', 'Brightpath Labs'], ['location', 'City (optional)', 'Lahore', 'half'], ['start', 'Start date', 'Jun 2025', 'half'], ['end', 'End date', 'Aug 2025', 'half'], ['current', 'I work here now', '', 'check'], ['bullets', 'What did you achieve? One point per line', 'Grew Instagram followers 60% in 3 months by posting daily reels', 'bullets']]
  },
  projects: {
    label: 'Project', blank: { name: '', role: '', tools: '', link: '', bullets: [] }, need: ['name'],
    fields: [['name', 'Project name', 'StudyBuddy app'], ['role', 'Your role', 'Team lead', 'half'], ['tools', 'Tools or skills used', 'React, Firebase', 'half'], ['link', 'Link (optional)', 'github.com/you/project'], ['bullets', 'What did it do, and what was the result?', 'Built a study-group app used by 300 classmates', 'bullets']]
  }
};

function stepsFor(r) {
  const S = {
    role: { sec: 'Goal', type: 'text', field: 'targetRole', required: true, q: 'What job are you applying for?', help: 'Name the role you want next. Every other answer will be shaped around it.', ph: 'e.g. Junior Software Developer', tip: 'Use the exact job title from the job ads you are targeting. Recruiters and ATS software search for it.' },
    level: { sec: 'Goal', type: 'level', required: true, q: 'Which of these best describes you?', help: 'This decides which sections come first on your resume.' },
    name: { sec: 'Contact', type: 'text', field: 'name', required: true, q: "What's your full name?", help: 'This will be the biggest text on the page.', ph: 'e.g. Ayesha Khan', auto: 'name' },
    email: { sec: 'Contact', type: 'text', field: 'email', input: 'email', required: true, check: isEmail, bad: 'That email address does not look right.', q: 'Which email should employers use?', help: "We'll also send your finished resume here.", ph: 'firstname.lastname@email.com', auto: 'email', tip: 'Use a professional address based on your name. Avoid nicknames and numbers like coolboy99.' },
    phone: { sec: 'Contact', type: 'text', field: 'phone', input: 'tel', q: 'What phone number can recruiters call?', help: 'Include your country code if you are applying abroad.', ph: '+92 300 1234567', auto: 'tel' },
    city: { sec: 'Contact', type: 'text', field: 'city', q: 'Which city are you based in?', help: 'City and country are enough. A full street address is no longer expected.', ph: 'Karachi, Pakistan', auto: 'address-level2' },
    links: { sec: 'Contact', type: 'links', q: 'Do you have a LinkedIn, portfolio or GitHub?', help: 'Add up to three links. Skip this if you do not have any yet.', tip: 'A LinkedIn profile that matches your resume builds trust. Customise its URL so it reads linkedin.com/in/yourname.' },
    photo: { sec: 'Contact', type: 'photo', q: 'Would you like a profile photo?', help: 'Optional. Common in Pakistan, the Middle East and parts of Europe and Asia. Leave it out for the USA, UK, Canada and Australia.', tip: 'Use a recent, well-lit headshot with a plain background and professional clothes. Some ATS systems ignore photos, so your text matters more.' },
    education: { sec: 'Education', type: 'entries', kind: 'education', q: 'Where did you study?', help: 'Start with your most recent degree or qualification.', tip: r.level === 'student' ? 'As a student, education goes near the top. Add strong coursework, honours or a GPA of 3.5 or higher.' : 'Keep education short. Degree, school and year are usually enough.' },
    experience: { sec: 'Experience', type: 'entries', kind: 'experience', q: 'Tell me about your work experience.', help: 'Internships, part-time jobs, freelance and volunteer roles all count. Most recent first.', tip: 'Strong bullets follow a formula: action verb, what you did, and a result with a number.' },
    projects: { sec: 'Experience', type: 'entries', kind: 'projects', q: 'Any projects you are proud of?', help: 'Class projects, personal apps, research, events you ran or anything you built.', tip: 'Projects are the best way to prove skills when you have little work history.' },
    skills: { sec: 'Skills', type: 'chips', field: 'skills', q: 'Which skills do you bring?', help: 'Type a skill and press Enter, or tap a suggestion. Aim for 6 to 12.', tip: 'Copy the exact skill names from the job ad, such as "Microsoft Excel" instead of "spreadsheets".' },
    languages: { sec: 'Skills', type: 'chips', field: 'languages', q: 'Which languages do you speak?', help: 'Add a level if it helps, such as "French (conversational)".' },
    certifications: { sec: 'Extras', type: 'lines', field: 'certifications', q: 'Any certifications or online courses?', help: 'One per line, with the year.', ph: 'Google Data Analytics Certificate, 2026\nAWS Cloud Practitioner, 2025' },
    awards: { sec: 'Extras', type: 'lines', field: 'awards', q: 'Any awards, scholarships or honours?', help: 'One per line.', ph: 'Merit scholarship, 2024\n1st place, University hackathon, 2025' },
    volunteer: { sec: 'Extras', type: 'lines', field: 'volunteer', q: 'Any volunteering or leadership roles?', help: 'Clubs, societies, community work. One per line, with a result if you can.', ph: 'Treasurer, Computing Society: managed a budget of $2,000 for 8 events' },
    summary: { sec: 'Summary', type: 'summary', q: 'Last question: your professional summary.', help: 'Two or three sentences at the top of your resume. I can draft it from your answers.', tip: 'Formula: who you are, your strongest proof, and the role you want.' },
    template: { sec: 'Finish', type: 'template', q: 'Pick a design.', help: 'All four are single-column and readable by applicant tracking systems. You can switch any time.' },
    finish: { sec: 'Finish', type: 'finish', q: 'Your resume is ready.', help: 'Download it, email it to yourself, or keep improving it.' }
  };
  const mid = ['student', 'changer'].includes(r.level)
    ? ['education', 'projects', 'experience'] : ['experience', 'projects', 'education'];
  return ['role', 'level', 'name', 'email', 'phone', 'city', 'links', 'photo', ...mid, 'skills', 'languages', 'certifications', 'awards', 'volunteer', 'summary', 'template', 'finish'].map(id => ({ id, ...S[id] }));
}

/* ---------------- State ---------------- */
let r = clone(EMPTY), cur = 0, steps = stepsFor(r);
let draft = { id: null, token: null };
let online = false;

function cleaned() {
  const c = clone(r);
  for (const k of Object.keys(ENTRY_FIELDS)) {
    const need = ENTRY_FIELDS[k].need;
    c[k] = (c[k] || []).filter(e => need.some(f => String(e[f] || '').trim()));
  }
  c.links = (c.links || []).map(s => s.trim()).filter(Boolean);
  return c;
}

/* ---------------- Saving ---------------- */
const saveState = $('saveState');
let saveTimer, saving = Promise.resolve();
function setSave(t, err) { saveState.textContent = t; saveState.classList.toggle('err', !!err); }

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(draft.token ? { 'x-edit-token': draft.token } : {}), ...(opts.headers || {}) }
  });
  return res;
}

function persistLocal() { window.RH.saveDraft({ id: draft.id, token: draft.token, resume: { ...r, step: cur } }); }

function scheduleSave() {
  persistLocal();
  setSave('Saving…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saving = saving.then(saveNow); }, 700);
}
async function saveNow() {
  persistLocal();
  if (!online) { setSave('Saved in this browser'); return; }
  const body = JSON.stringify({ resume: { ...cleaned(), step: cur } });
  try {
    let res = draft.id ? await api('/resumes/' + draft.id, { method: 'PUT', body }) : null;
    if (!res || res.status === 404) {
      res = await api('/resumes', { method: 'POST', body, headers: { 'x-edit-token': '' } });
      if (res.ok) { const j = await res.json(); draft.id = j.id; draft.token = j.token; persistLocal(); }
    }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Save failed');
    setSave('All changes saved');
  } catch (e) {
    setSave('Not saved to server. Kept in this browser.', true);
  }
}

/* ---------------- Preview ---------------- */
const preview = $('preview'), pvScroll = document.querySelector('.pv-scroll'), pvPage = document.querySelector('.pv-page');
let drawQueued = false;
function drawPreview() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => {
    drawQueued = false;
    const c = cleaned();
    preview.className = 'resume tpl-' + c.template;
    preview.innerHTML = window.RH.render(c);
    $('pvTpls').innerHTML = TEMPLATES.map(t => `<button type="button" data-t="${t.id}" aria-pressed="${t.id === r.template}">${t.name}</button>`).join('');
    fitPreview();
  });
}
function fitPreview() {
  const cw = pvScroll.clientWidth - 2 * parseFloat(getComputedStyle(pvScroll).paddingLeft || 0);
  const s = Math.min(1, cw / 640);
  pvPage.style.transform = `scale(${s})`;
  pvPage.style.marginLeft = Math.max(0, (cw - 640 * s) / 2) + 'px';
  pvPage.style.marginBottom = (pvPage.offsetHeight * (s - 1)) + 'px';
}
const pvObserver = new ResizeObserver(fitPreview);
pvObserver.observe(pvScroll);
$('pvTpls').addEventListener('click', e => { const t = e.target.dataset.t; if (t) { r.template = t; changed(); if (steps[cur].type === 'template') drawStep(); } });

function changed() { drawPreview(); scheduleSave(); }

/* ---------------- Toast ---------------- */
function toast(t) {
  const el = $('toast'); el.textContent = t; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------------- Step rendering ---------------- */
const body = $('qBody');

function sectionsBar() {
  const secs = [...new Set(steps.map(s => s.sec))];
  const curSec = steps[cur].sec;
  const curIdx = secs.indexOf(curSec);
  $('sections').innerHTML = secs.map((s, i) => `<button type="button" class="sec-chip ${s === curSec ? 'on' : i < curIdx ? 'done' : ''}" data-sec="${s}"><i>${i < curIdx ? '✓' : i + 1}</i><span>${s}</span></button>`).join('');
  $('progressBar').style.width = Math.round(cur / (steps.length - 1) * 100) + '%';
}

function input(id, value, { type = 'text', ph = '', big = false, auto = 'off', label = '' } = {}) {
  return `${label ? `<label for="${id}">${label}</label>` : ''}<input id="${id}" type="${type}" value="${esc(value)}" placeholder="${esc(ph)}" autocomplete="${auto}" class="${big ? 'big-input' : ''}">`;
}

function drawStep() {
  steps = stepsFor(r);
  cur = Math.max(0, Math.min(cur, steps.length - 1));
  const s = steps[cur];
  $('qCount').textContent = s.type === 'finish' ? 'All done' : `Question ${cur + 1} of ${steps.length - 1}`;
  $('qTitle').textContent = s.q;
  $('qHelp').textContent = s.help || '';
  $('qError').textContent = '';
  $('qTip').innerHTML = s.tip ? `<b>Tip</b>${esc(s.tip)}` : '';
  $('backBtn').disabled = cur === 0;
  $('skipBtn').hidden = !!s.required || ['template', 'finish', 'level'].includes(s.type) || (s.type === 'photo' && !!r.photo);
  if (s.type === 'photo') $('skipBtn').textContent = 'No photo'; else $('skipBtn').textContent = 'Skip for now';
  $('nextBtn').hidden = s.type === 'finish';
  $('nextBtn').textContent = s.id === 'summary' ? 'Choose a design' : s.type === 'template' ? 'Finish' : 'Next';
  document.querySelector('.q-kbd').hidden = !['text', 'links'].includes(s.type);

  const card = $('card');
  card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';

  body.innerHTML = RENDER[s.type](s);
  sectionsBar();
  const first = body.querySelector('input:not([type=checkbox]),textarea,button.choice[aria-pressed=true],button.choice');
  if (first && matchMedia('(pointer:fine)').matches) first.focus({ preventScroll: true });
  if (s.type === 'entries') body.querySelectorAll('.entry').forEach(coachEntry);
  if (s.type === 'summary') summaryChecks();
  r.step = cur;
}

const RENDER = {
  text: s => input('f-' + s.field, r[s.field], { type: s.input || 'text', ph: s.ph, big: true, auto: s.auto }) +
    (cur === 0 ? `<p class="suggest">Just looking around? <button type="button" class="btn link" id="exampleBtn">Fill everything with an example</button></p>` : ''),

  level: () => `<div class="choices">${LEVELS.map(([id, t, d]) => `<button type="button" class="choice" data-level="${id}" aria-pressed="${r.level === id}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>`,

  links: () => {
    const l = [...(r.links || []), '', '', ''].slice(0, 3);
    const ph = ['linkedin.com/in/yourname', 'github.com/yourname', 'yourportfolio.com'];
    return l.map((v, i) => input('f-link' + i, v, { type: 'text', ph: ph[i], label: ['LinkedIn', 'GitHub or portfolio', 'Another link'][i] })).join('');
  },

  photo: () => `<div class="photo-step">
      <div class="photo-drop" id="photoDrop">
        ${r.photo ? `<img src="${esc(r.photo)}" alt="Your profile photo">` : '<span>No photo</span>'}
      </div>
      <div class="photo-actions">
        <label class="btn primary file-btn">${r.photo ? 'Change photo' : 'Upload a photo'}<input id="photoInput" type="file" accept="image/jpeg,image/png,image/webp"></label>
        ${r.photo ? '<button type="button" class="btn ghost" id="photoRemove">Remove photo</button>' : ''}
        <p class="note">JPG or PNG. We crop it to a square and shrink it. You can also drop an image on the circle.</p>
      </div>
    </div>`,

  entries: s => {
    const def = ENTRY_FIELDS[s.kind];
    if (!r[s.kind]?.length) r[s.kind] = [clone(def.blank)];
    return `<div class="entries">${r[s.kind].map((e, i) => entryHtml(s.kind, e, i)).join('')}</div>
      <button type="button" class="btn ghost add-btn" data-add="${s.kind}">Add another ${def.label.toLowerCase()}</button>`;
  },

  chips: s => {
    const have = r[s.field] || [];
    return `<div class="chip-box" id="chipBox">${have.map((c, i) => `<span class="tag-chip">${esc(c)}<button type="button" data-rm="${i}" aria-label="Remove ${esc(c)}">×</button></span>`).join('')}
      <input id="chipInput" type="text" placeholder="${have.length ? 'Add another' : 'Type and press Enter'}" autocomplete="off" aria-label="Add ${s.field}"></div>
      ${suggestions(s.field)}`;
  },

  lines: s => `<textarea id="f-${s.field}" rows="5" placeholder="${esc(s.ph)}">${esc((r[s.field] || []).join('\n'))}</textarea>`,

  summary: () => `<textarea id="f-summary" rows="6" placeholder="Computer Science student with two internships building web apps…">${esc(r.summary)}</textarea>
    <div class="form-actions"><button type="button" class="btn ghost" id="draftBtn">Write a draft for me</button></div>
    <div class="coach" id="sumCoach"></div>`,

  template: () => `<div class="choices">${TEMPLATES.map(t => `<button type="button" class="choice tpl-choice" data-tpl="${t.id}" aria-pressed="${r.template === t.id}">
      <div class="mini"><div class="resume tpl-${t.id}">${window.RH.render({ ...cleaned(), template: t.id })}</div></div>
      <b>${t.name}</b><span>${t.desc}</span></button>`).join('')}</div>`,

  finish: () => {
    const { score, todo } = completeness();
    const offline = !online;
    return `<div class="finish">
      <div class="score-card"><b>${score}%</b><div><strong>Resume strength</strong>${todo.length ? `<ul>${todo.slice(0, 4).map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p>Everything recruiters look for is there. Nice work.</p>'}</div></div>
      <div>
        <label for="sendTo">Email my resume as a PDF to</label>
        <div class="send"><input id="sendTo" type="email" value="${esc(r.email)}" autocomplete="email"><button type="button" class="btn primary" id="sendBtn" ${offline ? 'disabled' : ''}>Send it</button></div>
        <div id="sendMsg"></div>
      </div>
      <div class="actions">
        <button type="button" class="btn ghost" id="pdfBtn" ${offline ? 'disabled' : ''}>Download PDF</button>
        <button type="button" class="btn ghost" id="copyBtn">Copy as text</button>
        <a class="btn ghost" href="index.html#ats">Check it against a job ad</a>
        <button type="button" class="btn ghost" id="restartBtn">Start a new resume</button>
      </div>
      ${offline ? '<p class="note">Download and email need the ResumeHub server, which is not running in this preview. Copy as text still works.</p>' : ''}
    </div>`;
  }
};

function entryHtml(kind, e, i) {
  const def = ENTRY_FIELDS[kind];
  const f = def.fields.map(([k, label, ph, kindOf]) => {
    const id = `e-${kind}-${i}-${k}`;
    if (kindOf === 'check') return `<label class="check"><input type="checkbox" id="${id}" data-k="${k}" ${e[k] ? 'checked' : ''}>${label}</label>`;
    if (kindOf === 'bullets') return `<label for="${id}">${label}</label><textarea id="${id}" data-k="${k}" rows="4" placeholder="${esc(ph)}">${esc((e[k] || []).join('\n'))}</textarea>
      <div class="verb-row" aria-label="Start a new point with">${VERBS.map(v => `<button type="button" data-verb="${v}">${v}</button>`).join('')}</div><div class="coach"></div>`;
    const dis = k === 'end' && e.current ? 'disabled' : '';
    return `<label class="${kindOf === 'half' ? 'half' : ''}" for="${id}">${label}<input id="${id}" data-k="${k}" type="text" value="${esc(k === 'end' && e.current ? 'Present' : e[k])}" placeholder="${esc(ph)}" ${dis} autocomplete="off"></label>`;
  });
  // pair up "half" fields into rows of two
  const out = []; let pair = [];
  def.fields.forEach(([, , , kindOf], j) => {
    if (kindOf === 'half') { pair.push(f[j]); if (pair.length === 2) { out.push(`<div class="grid2">${pair.join('')}</div>`); pair = []; } }
    else { if (pair.length) { out.push(`<div class="grid2">${pair.join('')}</div>`); pair = []; } out.push(f[j]); }
  });
  if (pair.length) out.push(`<div class="grid2">${pair.join('')}</div>`);
  return `<div class="entry" data-kind="${kind}" data-i="${i}">
    <div class="entry-head"><b>${def.label} ${i + 1}</b>${r[kind].length > 1 ? `<button type="button" data-del="${i}">Remove</button>` : ''}</div>
    ${out.join('')}</div>`;
}

function coachEntry(entryEl) {
  const box = entryEl.querySelector('.coach'); if (!box) return;
  const e = r[entryEl.dataset.kind][+entryEl.dataset.i];
  const b = e.bullets || [];
  if (!b.length) { box.innerHTML = '<div><em>Aim for 2 to 5 points. Start each with a verb and include a number where you can.</em></div>'; return; }
  const weak = b.filter(x => WEAK.test(x)), noNum = b.filter(x => !/\d/.test(x)), long = b.filter(x => words(x) > 28);
  const rows = [];
  rows.push(b.length >= 2 ? `<div class="ok">✓ ${b.length} points</div>` : `<div class="warn">• Add at least one more point</div>`);
  rows.push(noNum.length === 0 ? '<div class="ok">✓ Every point has a number</div>' : `<div class="warn">• ${noNum.length} point${noNum.length > 1 ? 's have' : ' has'} no number. How many, how much, how fast?</div>`);
  if (weak.length) rows.push(`<div class="warn">• Replace "${esc(weak[0].split(' ').slice(0, 2).join(' '))}…" with an action verb like Led or Built</div>`);
  if (long.length) rows.push(`<div class="warn">• Shorten long points to under 25 words</div>`);
  box.innerHTML = rows.join('');
}

function suggestions(field) {
  const have = new Set((r[field] || []).map(s => s.toLowerCase()));
  let pool = LANGS;
  if (field === 'skills') {
    pool = [];
    SKILL_MAP.forEach(([re, list]) => { if (re.test(r.targetRole || '')) pool.push(...list); });
    pool.push(...SOFT);
  }
  const list = [...new Set(pool)].filter(s => !have.has(s.toLowerCase())).slice(0, 14);
  return list.length ? `<div class="suggest">${field === 'skills' && r.targetRole ? `Suggested for ${esc(r.targetRole)}` : 'Suggestions'}<div class="suggest-row">${list.map(s => `<button type="button" data-sug="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div></div>` : '';
}

function pushChip(field, val) {
  const v = String(val).trim().replace(/,$/, '').trim();
  r[field] = r[field] || [];
  if (v && !r[field].some(x => x.toLowerCase() === v.toLowerCase())) r[field].push(v);
}
function addChip(field, val) {
  const ci = $('chipInput'); if (ci) ci.value = '';
  const v = val.trim().replace(/,$/, '').trim();
  if (!v) return;
  r[field] = r[field] || [];
  if (!r[field].some(x => x.toLowerCase() === v.toLowerCase())) r[field].push(v);
  changed(); drawStep();
  $('chipInput')?.focus();
}

function draftSummary() {
  const c = cleaned();
  const role = c.targetRole || 'professional';
  const job = c.experience[0], edu = c.education[0];
  const lead = {
    student: edu?.degree ? `${edu.degree} student${edu.school ? ' at ' + edu.school : ''}` : 'Motivated student',
    early: job?.title ? `${job.title} with early-career experience` : 'Early-career professional',
    experienced: job?.title ? `${job.title} with several years of experience` : `Experienced ${role}`,
    changer: `Career changer moving into ${role}`
  }[c.level] || 'Professional';
  const skills = c.skills.slice(0, 3);
  const s1 = `${lead}${skills.length ? ` skilled in ${skills.length > 1 ? skills.slice(0, -1).join(', ') + ' and ' + skills.at(-1) : skills[0]}` : ''}.`;
  const proofSrc = [...c.experience.map(e => ({ b: e.bullets, at: e.company })), ...c.projects.map(p => ({ b: p.bullets, at: p.name }))];
  let proof = '';
  for (const p of proofSrc) { const hit = (p.b || []).find(x => /\d/.test(x)); if (hit) { proof = `At ${p.at}, ${hit.charAt(0).toLowerCase() + hit.slice(1).replace(/\.$/, '')}.`; break; } }
  const s3 = `Now seeking a ${role} role${c.city ? ' in ' + c.city.split(',')[0] : ''}.`;
  return [s1, proof, s3].filter(Boolean).join(' ');
}

function summaryChecks() {
  const t = r.summary || '', n = words(t);
  const role = (r.targetRole || '').toLowerCase().split(/\s+/).filter(w => w.length > 3);
  const rows = [
    [n >= 25 && n <= 70, `${n} words (aim for 25 to 70)`],
    [/\d/.test(t), 'Includes a number or result'],
    [!role.length || role.some(w => t.toLowerCase().includes(w)), 'Mentions your target role'],
    [!/hard.?working|team player|go.?getter|motivated individual/i.test(t), 'Avoids clichés like "hard-working team player"']
  ];
  $('sumCoach').innerHTML = rows.map(([ok, txt]) => `<div class="${ok ? 'ok' : 'warn'}">${ok ? '✓' : '•'} ${txt}</div>`).join('');
}

function completeness() {
  const c = cleaned();
  const bullets = [...c.experience, ...c.projects].flatMap(e => e.bullets || []);
  const checks = [
    [!!c.name, 'Add your name'],
    [isEmail(c.email), 'Add a valid email'],
    [!!c.phone, 'Add a phone number'],
    [!!c.city, 'Add your city'],
    [c.links.length > 0, 'Add a LinkedIn or portfolio link'],
    [words(c.summary) >= 25, 'Write a 2 to 3 sentence summary'],
    [c.experience.length + c.projects.length > 0, 'Add a job or a project'],
    [bullets.length >= 3, 'Write at least 3 achievement points'],
    [bullets.length > 0 && bullets.filter(b => /\d/.test(b)).length / bullets.length >= 0.5, 'Put numbers in at least half of your points'],
    [c.education.length > 0, 'Add your education'],
    [c.skills.length >= 5, 'List at least 5 skills']
  ];
  return { score: Math.round(checks.filter(x => x[0]).length / checks.length * 100), todo: checks.filter(x => !x[0]).map(x => x[1]) };
}

/* ---------------- Photo ---------------- */
async function loadPhoto(file) {
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { $('qError').textContent = 'Please choose a JPG, PNG or WebP image.'; return; }
  if (file.size > 15e6) { $('qError').textContent = 'That image is too large. Choose one under 15 MB.'; return; }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight), size = 320;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
    // centre crop, biased slightly upward so faces stay in frame
    ctx.drawImage(img, (img.naturalWidth - side) / 2, Math.max(0, (img.naturalHeight - side) * 0.35), side, side, 0, 0, size, size);
    r.photo = c.toDataURL('image/jpeg', 0.85);
    changed(); drawStep(); toast('Photo added');
  } catch { $('qError').textContent = 'We could not read that image. Try another one.'; }
  finally { URL.revokeObjectURL(url); }
}

/* ---------------- Events ---------------- */
body.addEventListener('change', e => { if (e.target.id === 'photoInput') loadPhoto(e.target.files[0]); });
body.addEventListener('dragover', e => { if (e.target.closest('#photoDrop')) { e.preventDefault(); e.target.closest('#photoDrop').classList.add('over'); } });
body.addEventListener('dragleave', e => e.target.closest('#photoDrop')?.classList.remove('over'));
body.addEventListener('drop', e => { if (e.target.closest('#photoDrop')) { e.preventDefault(); loadPhoto(e.dataTransfer.files[0]); } });
body.addEventListener('input', e => {
  const t = e.target, s = steps[cur];
  if (t.id === 'photoInput') return;
  if (t.id === 'chipInput') { if (t.value.includes(',')) { const parts = t.value.split(','); parts.slice(0, -1).forEach(p => pushChip(s.field, p)); t.value = parts.at(-1); changed(); drawStep(); } return; }
  if (s.type === 'text') r[s.field] = t.value;
  else if (s.type === 'links') r.links = [0, 1, 2].map(i => $('f-link' + i).value);
  else if (s.type === 'lines') r[s.field] = t.value.split('\n').map(x => x.trim()).filter(Boolean);
  else if (s.type === 'summary') { r.summary = t.value; summaryChecks(); }
  else if (s.type === 'entries') {
    const box = t.closest('.entry'); if (!box) return;
    const e2 = r[box.dataset.kind][+box.dataset.i], k = t.dataset.k;
    if (k === 'bullets') { e2.bullets = t.value.split('\n').map(x => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean); coachEntry(box); }
    else if (k === 'current') { e2.current = t.checked; const end = box.querySelector('[data-k=end]'); end.disabled = t.checked; end.value = t.checked ? 'Present' : e2.end; }
    else if (k) e2[k] = t.value;
  }
  $('qError').textContent = '';
  changed();
});

body.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  const s = steps[cur];
  if (t.dataset.level) { r.level = t.dataset.level; changed(); go(1); }
  else if (t.dataset.tpl) { r.template = t.dataset.tpl; changed(); body.querySelectorAll('[data-tpl]').forEach(b => b.setAttribute('aria-pressed', b === t)); }
  else if (t.dataset.add) { r[t.dataset.add].push(clone(ENTRY_FIELDS[t.dataset.add].blank)); drawStep(); body.querySelectorAll('.entry')[r[t.dataset.add].length - 1].querySelector('input').focus(); }
  else if (t.dataset.del !== undefined) { r[s.kind].splice(+t.dataset.del, 1); changed(); drawStep(); }
  else if (t.dataset.verb) {
    const ta = t.closest('.entry').querySelector('textarea');
    ta.value = ta.value.replace(/\s*$/, '') + (ta.value.trim() ? '\n' : '') + t.dataset.verb + ' ';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  else if (t.dataset.rm !== undefined) { r[s.field].splice(+t.dataset.rm, 1); changed(); drawStep(); }
  else if (t.dataset.sug) addChip(s.field, t.dataset.sug);
  else if (t.id === 'photoRemove') { r.photo = ''; changed(); drawStep(); toast('Photo removed'); }
  else if (t.id === 'exampleBtn') { r = { ...clone(SAMPLE), template: r.template }; changed(); toast('Example loaded. Change anything you like.'); drawStep(); }
  else if (t.id === 'draftBtn') {
    if (r.summary.trim() && t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Replace my text? Tap again'; return; }
    r.summary = draftSummary(); $('f-summary').value = r.summary; summaryChecks(); changed();
    t.dataset.sure = ''; t.textContent = 'Write another draft';
  }
  else if (t.id === 'copyBtn') {
    try { await navigator.clipboard.writeText(window.RH.text(cleaned())); toast('Resume text copied'); }
    catch { toast('Your browser blocked copying'); }
  }
  else if (t.id === 'pdfBtn') downloadPdf(t);
  else if (t.id === 'sendBtn') sendEmail(t);
  else if (t.id === 'restartBtn') {
    if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Tap again to clear everything'; return; }
    try { localStorage.removeItem(window.RH.DRAFT_KEY); } catch {}
    r = clone(EMPTY); draft = { id: null, token: null }; cur = 0; changed(); drawStep();
  }
});

body.addEventListener('keydown', e => {
  if (e.target.id === 'chipInput') {
    if (e.key === 'Enter') { e.preventDefault(); e.target.value.trim() ? addChip(steps[cur].field, e.target.value) : go(1); }
    else if (e.key === 'Backspace' && !e.target.value && r[steps[cur].field]?.length) { r[steps[cur].field].pop(); changed(); drawStep(); $('chipInput').focus(); }
    return;
  }
  if (e.key === 'Enter' && e.target.tagName === 'INPUT' && ['text', 'links'].includes(steps[cur].type)) { e.preventDefault(); go(1); }
});
body.addEventListener('focusout', e => {
  if (e.target.id === 'chipInput' && e.target.value.trim()) { const v = e.target.value; e.target.value = ''; pushChip(steps[cur].field, v); changed(); }
});

function validate() {
  const s = steps[cur];
  if (s.type === 'text') {
    const v = (r[s.field] || '').trim();
    if (s.required && !v) return 'Please answer this one. It is needed for your resume.';
    if (v && s.check && !s.check(v)) return s.bad;
  }
  if (s.type === 'level' && !r.level) return 'Pick the option closest to you.';
  if (s.type === 'entries') {
    const def = ENTRY_FIELDS[s.kind];
    const bad = r[s.kind].findIndex(e => def.need.some(f => String(e[f] || '').trim()) && !def.need.every(f => String(e[f] || '').trim()));
    if (bad >= 0) return `${def.label} ${bad + 1} is missing: ${def.need.filter(f => !String(r[s.kind][bad][f] || '').trim()).join(' and ')}.`;
  }
  return '';
}

function go(d) {
  if (d > 0) {
    const err = validate();
    if (err) { $('qError').textContent = err; return; }
  }
  const s = steps[cur];
  if (s.type === 'entries') { r[s.kind] = cleaned()[s.kind]; }
  if (s.type === 'chips') { const ci = $('chipInput'); if (ci?.value.trim()) { pushChip(s.field, ci.value); ci.value = ''; } }
  cur = Math.max(0, Math.min(steps.length - 1, cur + d));
  changed(); drawStep();
  scrollTo({ top: 0, behavior: 'smooth' });
}
$('nextBtn').addEventListener('click', () => go(1));
$('backBtn').addEventListener('click', () => go(-1));
$('skipBtn').addEventListener('click', () => {
  const s = steps[cur];
  if (s.type === 'entries') r[s.kind] = cleaned()[s.kind];
  cur++; changed(); drawStep(); scrollTo({ top: 0 });
});
$('sections').addEventListener('click', e => {
  const b = e.target.closest('[data-sec]'); if (!b) return;
  const target = steps.findIndex(s => s.sec === b.dataset.sec);
  const firstMissing = steps.findIndex((s, i) => i < target && s.required && !(s.field ? String(r[s.field] || '').trim() : r.level));
  cur = firstMissing >= 0 ? firstMissing : target;
  if (firstMissing >= 0) toast('Answer this first, then you can jump ahead.');
  changed(); drawStep();
});

/* preview open/close on small screens */
$('previewBtn').addEventListener('click', () => { $('previewPane').classList.add('open'); $('previewBtn').setAttribute('aria-expanded', true); fitPreview(); });
$('previewClose').addEventListener('click', () => { $('previewPane').classList.remove('open'); $('previewBtn').setAttribute('aria-expanded', false); });
addEventListener('keydown', e => { if (e.key === 'Escape') $('previewClose').click(); });

/* ---------------- Server actions ---------------- */
async function ensureSaved() { clearTimeout(saveTimer); await saving; saving = saveNow(); await saving; return !!draft.id; }

async function downloadPdf(btn) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = 'Preparing PDF…';
  try {
    if (!(await ensureSaved())) throw new Error('Could not save your resume first.');
    const res = await api(`/resumes/${draft.id}/pdf`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'PDF failed');
    const blob = await res.blob(), url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${(r.name || 'My').replace(/[^\p{L}\p{N}]+/gu, '-')}-Resume.pdf`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('PDF downloaded');
  } catch (e) { toast(e.message); }
  btn.disabled = false; btn.textContent = old;
}

async function sendEmail(btn) {
  const to = $('sendTo').value.trim(), msg = $('sendMsg');
  if (!isEmail(to)) { msg.innerHTML = '<p class="done-msg err">Enter a valid email address.</p>'; return; }
  btn.disabled = true; btn.textContent = 'Sending…';
  try {
    if (!(await ensureSaved())) throw new Error('Could not save your resume first.');
    const res = await api(`/resumes/${draft.id}/email`, { method: 'POST', body: JSON.stringify({ to }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'Sending failed.');
    msg.innerHTML = `<p class="done-msg">Sent to ${esc(j.to)}. Check your inbox (and spam folder) in a minute.${j.mode === 'test' ? ' <br><small>The server is in test mode, so the email was saved on the server instead of delivered.</small>' : ''}</p>`;
  } catch (e) { msg.innerHTML = `<p class="done-msg err">${esc(e.message)}</p>`; }
  btn.disabled = false; btn.textContent = 'Send it';
}

/* ---------------- Start ---------------- */
async function start(hotData) {
  const saved = window.RH.loadDraft();
  if (saved) { draft = { id: saved.id || null, token: saved.token || null }; r = { ...clone(EMPTY), ...saved.resume }; cur = saved.resume.step || 0; }
  if (hotData?.r) { r = { ...clone(EMPTY), ...hotData.r }; cur = hotData.cur || 0; }
  drawStep(); drawPreview();
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 3000);
    const res = await fetch('/api/health', { signal: ctl.signal }); clearTimeout(tm);
    online = res.ok && (await res.json()).ok === true;
  } catch { online = false; }
  setSave(online ? (draft.id ? 'All changes saved' : '') : 'Preview mode: saved in this browser');
  if (steps[cur].type === 'finish') drawStep();
}
window.claude?.hot?.snapshot?.(() => ({ r, cur }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start();
}
