/* ResumeHub – plain JavaScript, no build step */
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
async function copy(text, msgEl, label) {
  try { await navigator.clipboard.writeText(text); msgEl.textContent = label + ' copied.'; }
  catch { msgEl.textContent = 'Copy was blocked by the browser. Select the text and copy it by hand.'; }
  clearTimeout(msgEl._t); msgEl._t = setTimeout(() => msgEl.textContent = '', 2500);
}

/* ---------- Data ---------- */
const { TEMPLATES, SAMPLE } = window.RH;
const renderResume = window.RH.render;

const TIPS = {
  'Contact': {
    list: ['Put your full name in the largest text on the page.', 'Include a professional email, phone number and city. A full street address is no longer needed.', 'Add a LinkedIn or portfolio link if it is up to date.', 'Keep contact details in the body of the page, not in a header or footer, so an ATS can read them.'],
    weak: 'coolguy99@mail.com · 123 Long Street, Apt 4, Springfield 00000', strong: 'alex.morgan@email.com · (555) 010-2233 · Denver, CO · linkedin.com/in/alexmorgan'
  },
  'Summary': {
    list: ['Write 2 to 3 sentences, aimed at the job you want.', 'Lead with who you are, then your strongest proof, then what you are looking for.', 'Reuse key words from the job ad.', 'Skip "hard-working team player". Show it with a result instead.'],
    weak: 'Hard-working, motivated individual seeking a challenging position where I can grow.', strong: 'Marketing graduate with 2 internships running social campaigns that grew followers 60%. Seeking an entry-level content role in consumer tech.'
  },
  'Experience': {
    list: ['List jobs newest first, with title, employer and dates.', 'Use 3 to 5 bullets per role, each starting with an action verb.', 'Add numbers: money, time, people, percentages.', 'Part-time jobs, volunteering and club roles count, especially for students.'],
    weak: 'Responsible for social media accounts.', strong: 'Grew the club Instagram from 400 to 2,100 followers in 6 months with a weekly content calendar.'
  },
  'Education': {
    list: ['Put education first if you are a student or graduated in the last 2 years.', 'Include degree, school and graduation year (expected is fine).', 'Add GPA only if it is 3.5 or higher, or if the employer asks.', 'Relevant coursework, honours and a thesis can fill a thin page.'],
    weak: 'College, 2022–2026, studied business stuff', strong: 'B.B.A. Finance, expected May 2027 · State University · GPA 3.6 · Dean\'s List (4 terms)'
  },
  'Skills': {
    list: ['Separate hard skills (tools, languages) from soft skills.', 'Match the exact names used in the job ad, such as "Microsoft Excel" not "spreadsheets".', 'Leave out skill bars and star ratings. ATS systems cannot read them.', 'Only list what you could discuss in an interview.'],
    weak: 'Computers ★★★★☆, Communication ★★★★★', strong: 'Excel (pivot tables, VLOOKUP), SQL, Tableau, Python (pandas) · Spanish (fluent)'
  },
  'Projects': {
    list: ['Great for students and career changers with little work history.', 'Give each project a name, your role, the tools used and the result.', 'Link to a live demo or repository when you can.', 'Treat projects exactly like jobs: action verbs and numbers.'],
    weak: 'Made a website for class.', strong: 'Built a recipe-sharing web app (React, Firebase) used by 300 classmates; led a team of 3 and presented to 80 people at demo day.'
  }
};

const VERBS = {
  'Leadership': ['Led', 'Directed', 'Managed', 'Coordinated', 'Supervised', 'Mentored', 'Delegated', 'Chaired', 'Headed', 'Orchestrated', 'Spearheaded', 'Guided', 'Recruited', 'Trained', 'Motivated', 'Oversaw', 'Mobilised', 'Championed', 'Steered', 'Facilitated'],
  'Achievement': ['Achieved', 'Exceeded', 'Surpassed', 'Won', 'Earned', 'Delivered', 'Boosted', 'Increased', 'Grew', 'Expanded', 'Doubled', 'Accelerated', 'Maximised', 'Outperformed', 'Secured', 'Attained', 'Completed', 'Awarded', 'Ranked', 'Captured'],
  'Technical': ['Built', 'Developed', 'Engineered', 'Programmed', 'Designed', 'Automated', 'Configured', 'Debugged', 'Deployed', 'Integrated', 'Migrated', 'Optimised', 'Tested', 'Implemented', 'Architected', 'Coded', 'Modelled', 'Refactored', 'Scaled', 'Maintained'],
  'Communication': ['Presented', 'Wrote', 'Authored', 'Edited', 'Negotiated', 'Persuaded', 'Pitched', 'Published', 'Briefed', 'Advised', 'Consulted', 'Promoted', 'Translated', 'Documented', 'Interviewed', 'Moderated', 'Corresponded', 'Lectured', 'Reported', 'Explained'],
  'Improvement': ['Improved', 'Streamlined', 'Reduced', 'Cut', 'Simplified', 'Redesigned', 'Restructured', 'Upgraded', 'Revamped', 'Resolved', 'Saved', 'Consolidated', 'Standardised', 'Modernised', 'Enhanced', 'Strengthened', 'Overhauled', 'Fixed', 'Refined', 'Transformed'],
  'Analysis': ['Analysed', 'Assessed', 'Audited', 'Calculated', 'Evaluated', 'Forecast', 'Identified', 'Investigated', 'Measured', 'Researched', 'Surveyed', 'Tracked', 'Mapped', 'Quantified', 'Reviewed', 'Tested', 'Diagnosed', 'Examined', 'Interpreted', 'Validated']
};

const ATS_RULES = [
  ['Use standard headings', 'Write "Experience", "Education", "Skills". Creative names like "My Journey" can confuse parsers.'],
  ['Mirror the job ad', 'Use the same words the posting uses for skills and tools, spelled the same way.'],
  ['Keep one column', 'Tables, text boxes and two-column layouts can scramble the reading order.'],
  ['Skip images and icons', 'Photos, logos, charts and skill bars are invisible to most ATS software.'],
  ['Pick a simple file', 'Send .docx or a text-based PDF unless the ad asks for something else. Never a scanned image.'],
  ['Spell out acronyms once', 'Write "Search Engine Optimisation (SEO)" so both versions match a search.']
];

const MISTAKES = [
  ['Typos and grammar errors', 'Many recruiters reject a resume for a single typo.', 'Read it aloud, run a spell-checker, and ask someone else to proofread.'],
  ['Listing duties, not results', '"Responsible for…" tells them what you were meant to do, not what you did.', 'Start with an action verb and end with a measurable result.'],
  ['One resume for every job', 'A generic resume misses the keywords each employer searches for.', 'Tailor your summary and skills to each job ad. The ATS checker helps.'],
  ['Too long', 'Recruiters skim in seconds. Extra pages bury your best points.', 'Keep it to one page for students and early-career roles, two at most for experienced hires.'],
  ['Unprofessional email', 'A joke address looks careless.', 'Use firstname.lastname at a mainstream provider.'],
  ['Fancy layouts and graphics', 'Columns, icons and photos break ATS parsing.', 'Use a clean single-column template with standard fonts.'],
  ['Vague summary', '"Motivated team player" could describe anyone.', 'Name your field, your strongest proof, and the role you want.'],
  ['Missing dates or gaps unexplained', 'Missing dates raise questions.', 'Include month and year. Briefly note study, caregiving or travel for long gaps.'],
  ['Irrelevant personal details', 'Age, photo, marital status and religion are not needed in most countries.', 'Leave them out unless local custom or the employer asks.'],
  ['Inconsistent formatting', 'Mixed fonts, date styles and bullet shapes look sloppy.', 'Pick one style for dates, bullets and headings and use it everywhere.'],
  ['Lying or exaggerating', 'Background checks and interviews expose it quickly.', 'Be accurate. Frame real experience well instead.'],
  ['Wrong file name', '"resume_final_v3.pdf" looks unfinished.', 'Name it FirstName-LastName-Resume.pdf.']
];

const QUIZ = [
  ['Responsible for managing the store\'s social media.', 'Grew store Instagram followers 85% in 4 months by posting 5 reels a week.', 1, 'It starts with a verb and shows a measurable result.'],
  ['Increased tutoring sign-ups 30% by launching online booking.', 'Helped out with tutoring sign-ups.', 0, 'Numbers and a clear action beat vague help.'],
  ['Worked on a team project for a class.', 'Led a 4-person team to build a budgeting app, earning the top grade of 60 students.', 1, 'It names your role, the size of the team and the outcome.'],
  ['Handled customer complaints.', 'Resolved 30+ customer issues a week, keeping a 4.8/5 satisfaction score.', 1, 'Volume and quality figures make the skill concrete.'],
  ['Cut report preparation time from 6 hours to 1 by automating it in Excel.', 'Good with Excel and reports.', 0, 'It proves the skill instead of claiming it.']
];

const RESOURCES = [
  { cat: 'Interviews', title: 'The STAR method', desc: 'Answer behavioural questions with a clear story.', steps: ['Situation: set the scene in one sentence.', 'Task: say what you had to achieve.', 'Action: describe what you did, using "I" not "we".', 'Result: end with the outcome, ideally a number.'] },
  { cat: 'Interviews', title: 'Questions to prepare', desc: 'Practise these before any first interview.', steps: ['Tell me about yourself (keep it to 60–90 seconds).', 'Why do you want this role and this company?', 'Describe a challenge you solved.', 'What is a weakness you are working on?', 'What questions do you have for us? Always ask two.'] },
  { cat: 'Cover letters', title: 'Cover letter in four paragraphs', desc: 'A structure that fits on half a page.', steps: ['Hook: the role, and one line on why you fit.', 'Proof: one or two results that match the job ad.', 'Fit: why this company in particular.', 'Close: thank them and ask for a conversation.'] },
  { cat: 'Cover letters', title: 'Tailoring checklist', desc: 'Make every letter specific.', steps: ['Address a named person when you can find one.', 'Mention the exact job title.', 'Reuse two or three key words from the ad.', 'Keep it under 300 words.'] },
  { cat: 'LinkedIn', title: 'Profile basics', desc: 'Make your profile match your resume.', steps: ['Use a clear, friendly headshot.', 'Write a headline with your target role, not just "Student".', 'Turn your summary into a short About section.', 'Add skills that match your resume and ask for 2–3 endorsements.'] },
  { cat: 'LinkedIn', title: 'Networking messages', desc: 'Reach out without feeling awkward.', steps: ['Personalise every connection request.', 'Say how you found them and why you are writing.', 'Ask for 15 minutes of advice, not a job.', 'Follow up once after a week, then thank them.'] },
  { cat: 'Job search', title: 'Weekly job search plan', desc: 'Stay consistent without burning out.', steps: ['Pick 10–15 target companies.', 'Apply to 5–10 well-matched roles a week rather than 50 random ones.', 'Track every application in a spreadsheet.', 'Spend a third of your time networking, not only applying.'] },
  { cat: 'Job search', title: 'Where students find jobs', desc: 'Places beyond the big job boards.', steps: ['Your university careers office and job portal.', 'Career fairs and employer info sessions.', 'Company career pages directly.', 'Alumni networks and professors\' contacts.'] },
  { cat: 'Skills', title: 'Build experience fast', desc: 'Ways to add lines to a thin resume.', steps: ['Volunteer for a non-profit that needs your skills.', 'Do a small freelance or campus project.', 'Join a hackathon, case competition or student club committee.', 'Earn a recognised short certification in your field.'] },
  { cat: 'Skills', title: 'Transferable skills', desc: 'Turn part-time work into resume gold.', steps: ['Retail and hospitality: customer service, sales, working under pressure.', 'Tutoring: communication, planning, patience.', 'Club roles: leadership, budgeting, event planning.', 'Group projects: teamwork, deadlines, conflict resolution.'] }
];

const STOP = new Set('a an and are as at be been but by can could do does for from has have he her his how i if in into is it its may more most must no not of on or our out over per she should so such than that the their them then there these they this those to under up us was we were what when where which while who why will with within would you your yours about across after all also am any because before being both each etc every few further get getting given go going had able ability apply applicant applicants based candidate candidates company competitive role position job jobs including include includes looking new one opportunity part plus preferred related required requirements responsibilities strong team well work working year years using use day days help ideal join make need offer other own provide qualifications seeking skills skill experience equal employer environment great time'.split(' '));

/* ---------- Header & nav ---------- */
const menuBtn = $('menuBtn'), nav = $('nav');
menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open);
});
nav.addEventListener('click', e => { if (e.target.tagName === 'A') { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', false); } });

const sections = [...document.querySelectorAll('main section[id]')];
const navLinks = [...nav.querySelectorAll('a')];
const secObserver = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (en.isIntersecting) navLinks.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
  });
}, { rootMargin: '-45% 0px -50% 0px' });
sections.forEach(s => secObserver.observe(s));

const toTop = $('toTop');
addEventListener('scroll', () => toTop.classList.toggle('show', scrollY > 700), { passive: true });

/* ---------- Templates gallery ---------- */
let tplFilter = 'All';
function drawTemplates() {
  const cats = ['All', ...new Set(TEMPLATES.map(t => t.cat))];
  $('tplFilters').innerHTML = cats.map(c => `<button class="pill" role="tab" aria-selected="${c === tplFilter}" data-c="${c}">${c}</button>`).join('');
  $('tplGrid').innerHTML = TEMPLATES.filter(t => tplFilter === 'All' || t.cat === tplFilter).map(t => `
    <div class="tpl">
      <div class="tpl-thumb"><div class="resume tpl-${t.id}">${renderResume({ ...SAMPLE, template: t.id })}</div></div>
      <div class="tpl-body">
        <span class="tpl-tag">${t.cat}</span>
        <h3>${t.name}</h3>
        <p>${t.desc}</p>
        <div class="tpl-actions"><button class="btn primary" data-use="${t.id}">Use this template</button></div>
      </div>
    </div>`).join('');
}
$('tplFilters').addEventListener('click', e => { const c = e.target.dataset.c; if (c) { tplFilter = c; drawTemplates(); } });
$('tplGrid').addEventListener('click', e => {
  const id = e.target.dataset.use; if (!id) return;
  const d = window.RH.loadDraft() || { id: null, token: null, resume: { ...window.RH.EMPTY } };
  d.resume.template = id;
  window.RH.saveDraft(d);
  location.href = 'builder.html';
});

/* ---------- Tips ---------- */
let tipSel = 'Summary';
function drawTips() {
  $('tipTabs').innerHTML = Object.keys(TIPS).map(k => `<button class="tab" role="tab" aria-selected="${k === tipSel}" data-k="${k}">${k}</button>`).join('');
  const t = TIPS[tipSel];
  $('tipPanel').innerHTML = `
    <div><h3>${tipSel}</h3><ul>${t.list.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>
    <div><div class="ex weak"><b>Weak</b>${esc(t.weak)}</div><div class="ex strong"><b>Strong</b>${esc(t.strong)}</div></div>`;
}
$('tipTabs').addEventListener('click', e => { const k = e.target.dataset.k; if (k) { tipSel = k; drawTips(); } });
$('tipTabs').addEventListener('keydown', e => {
  if (!/Arrow(Left|Right)/.test(e.key)) return;
  const keys = Object.keys(TIPS), i = keys.indexOf(tipSel);
  tipSel = keys[(i + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
  drawTips(); $('tipTabs').querySelector('[aria-selected=true]').focus();
});

let verbSel = 'Leadership';
function drawVerbs() {
  $('verbFilters').innerHTML = Object.keys(VERBS).map(k => `<button class="pill ${k === verbSel ? 'on' : ''}" data-k="${k}">${k}</button>`).join('');
  $('verbChips').innerHTML = VERBS[verbSel].map(v => `<button class="chip" data-v="${v}">${v}</button>`).join('');
}
$('verbFilters').addEventListener('click', e => { const k = e.target.dataset.k; if (k) { verbSel = k; drawVerbs(); } });
$('verbChips').addEventListener('click', e => { const v = e.target.dataset.v; if (v) copy(v, $('verbMsg'), `"${v}"`); });

/* ---------- ATS ---------- */
$('atsRules').innerHTML = ATS_RULES.map(([h, p]) => `<div class="rule"><h4>${h}</h4><p>${p}</p></div>`).join('');
const tokens = t => (t.toLowerCase().match(/[a-z][a-z0-9+#.\-]*[a-z0-9+#]|[a-z]/g) || []).filter(w => w.length > 1 && !STOP.has(w));
function keywords(jd) {
  const w = tokens(jd), freq = {};
  w.forEach(x => freq[x] = (freq[x] || 0) + 1);
  for (let i = 0; i < w.length - 1; i++) { const b = w[i] + ' ' + w[i + 1]; freq[b] = (freq[b] || 0) + 1; }
  return Object.entries(freq)
    .filter(([k, n]) => k.includes(' ') ? n >= 2 : (n >= 2 || k.length > 4))
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 25).map(([k]) => k);
}
function checkATS() {
  const jd = $('jd').value, rt = $('rt').value, out = $('atsResult');
  if (!jd.trim() || !rt.trim()) { out.innerHTML = '<p class="note">Paste both a job description and your resume text first.</p>'; return; }
  const kws = keywords(jd), rtl = ' ' + tokens(rt).join(' ') + ' ';
  const hit = kws.filter(k => rtl.includes(' ' + k + ' ')), miss = kws.filter(k => !hit.includes(k));
  const score = kws.length ? Math.round(hit.length / kws.length * 100) : 0;
  const low = rt.toLowerCase(), wc = rt.trim().split(/\s+/).length;
  const fmt = [
    [/@/.test(rt), 'Email address found'],
    [/\d{3}[\s.\-)]*\d{3}[\s.\-]*\d{3,4}/.test(rt), 'Phone number found'],
    [/experience/.test(low), 'Has an "Experience" heading'],
    [/education/.test(low), 'Has an "Education" heading'],
    [/skills/.test(low), 'Has a "Skills" heading'],
    [wc >= 250 && wc <= 800, `Length: ${wc} words (aim for 250–800)`],
    [(rt.match(/\d+%|\$\d|\d+\+?/g) || []).length >= 3, 'Uses numbers to show results']
  ];
  const verdict = score >= 75 ? 'Strong match. Fine-tune and apply.' : score >= 50 ? 'Fair match. Add the missing keywords you genuinely have.' : 'Weak match. Tailor your summary, skills and bullets to this ad.';
  out.innerHTML = `
    <div class="score"><b>${score}%</b><div class="meter"><i style="width:${score}%"></i></div><span>${verdict}</span></div>
    <h4>Matched keywords (${hit.length})</h4><div class="kw hit">${hit.map(k => `<span>${esc(k)}</span>`).join('') || '<span>None yet</span>'}</div>
    <h4>Missing keywords (${miss.length})</h4><div class="kw miss">${miss.map(k => `<span>${esc(k)}</span>`).join('') || '<span>None</span>'}</div>
    <h4>Format checks</h4><ul class="fmt">${fmt.map(([ok, t]) => `<li class="${ok ? 'ok' : 'no'}">${esc(t)}</li>`).join('')}</ul>`;
}
$('checkBtn').addEventListener('click', checkATS);
$('useBuilderBtn').addEventListener('click', () => {
  const d = window.RH.loadDraft();
  $('rt').value = d ? window.RH.text(d.resume) : '';
  if (!d) $('atsResult').innerHTML = '<p class="note">No saved resume in this browser yet. <a href="builder.html">Build one</a>, or paste your text.</p>';
});
$('demoBtn').addEventListener('click', () => {
  $('jd').value = 'Junior Software Developer\nWe are looking for a junior software developer to join our product team. You will build features in React and Python, write unit tests, and work with REST APIs and SQL databases. Experience with Git, Docker and Agile teams is a plus. Strong communication skills and a computer science degree preferred. You will collaborate with designers and help improve performance of our web dashboard.';
  $('rt').value = window.RH.text(SAMPLE);
  checkATS();
});

/* ---------- Mistakes & quiz ---------- */
$('mistGrid').innerHTML = MISTAKES.map(([t, why, fix], i) => `
  <button class="mist" aria-expanded="false">
    <small>Mistake ${i + 1}</small><h4>${t}</h4>
    <p class="why">${why}</p><p class="fix">${fix}</p>
    <span class="more">Show the fix</span>
  </button>`).join('');
$('mistGrid').addEventListener('click', e => {
  const c = e.target.closest('.mist'); if (!c) return;
  const open = c.classList.toggle('open');
  c.setAttribute('aria-expanded', open);
  c.querySelector('.more').textContent = open ? 'Show the problem' : 'Show the fix';
});

const answers = {};
function drawQuiz() {
  const done = Object.keys(answers).length, right = Object.entries(answers).filter(([i, a]) => QUIZ[i][2] === a).length;
  $('quiz').innerHTML = QUIZ.map(([a, b, ans, why], i) => {
    const pick = answers[i];
    const cls = j => pick === undefined ? '' : j === ans ? 'right' : j === pick ? 'wrong' : '';
    return `<div class="q"><p>Question ${i + 1}</p><div class="q-opts">
      ${[a, b].map((t, j) => `<button class="q-opt ${cls(j)}" data-q="${i}" data-a="${j}" ${pick !== undefined ? 'disabled' : ''}>${esc(t)}</button>`).join('')}
      </div>${pick !== undefined ? `<p class="q-why">${pick === ans ? 'Correct. ' : 'Not quite. '}${why}</p>` : ''}</div>`;
  }).join('') + `<p class="q-score">${done === QUIZ.length ? `You scored ${right} of ${QUIZ.length}. ` : `Answered ${done} of ${QUIZ.length}.`}</p>
  ${done === QUIZ.length ? '<button class="btn ghost" id="quizReset">Try again</button>' : ''}`;
}
$('quiz').addEventListener('click', e => {
  if (e.target.id === 'quizReset') { for (const k in answers) delete answers[k]; drawQuiz(); return; }
  const q = e.target.closest('.q-opt'); if (!q || q.disabled) return;
  answers[q.dataset.q] = +q.dataset.a; drawQuiz();
});

/* ---------- Resources ---------- */
let resCat = 'All';
function drawResources() {
  const cats = ['All', ...new Set(RESOURCES.map(r => r.cat))];
  $('resFilters').innerHTML = cats.map(c => `<button class="pill ${c === resCat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('');
  const q = $('resSearch').value.toLowerCase().trim();
  const list = RESOURCES.filter(r => (resCat === 'All' || r.cat === resCat) && (!q || (r.title + r.desc + r.steps.join(' ')).toLowerCase().includes(q)));
  $('resGrid').innerHTML = list.map(r => `
    <div class="res"><small>${r.cat}</small><h4>${r.title}</h4><p>${r.desc}</p>
      <details><summary>Read the guide</summary><ol>${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details></div>`).join('');
  $('resEmpty').hidden = list.length > 0;
}
$('resFilters').addEventListener('click', e => { const c = e.target.dataset.c; if (c) { resCat = c; drawResources(); } });
$('resSearch').addEventListener('input', drawResources);

/* ---------- Reveal on scroll ---------- */
const revealObserver = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); } }), { threshold: .12 });
document.querySelectorAll('.sec-head,.tpl-grid,.flow,.ats-rules,.mist-grid,.res-grid,.formula').forEach(el => { el.classList.add('reveal'); revealObserver.observe(el); });

/* ---------- Start ---------- */
drawTemplates(); drawTips(); drawVerbs(); drawResources(); drawQuiz();
}
