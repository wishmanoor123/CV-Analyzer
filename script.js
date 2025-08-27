/************ Setup: PDF.js worker ************/
if (window['pdfjsLib']) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.12.313/pdf.worker.min.js';
}

/************ Elements ************/
const dropZone = document.getElementById('dropZone');
const browseBtn = document.getElementById('browseBtn');
const fileInput = document.getElementById('resumeUpload');
const fileNameEl = document.getElementById('fileName');

const jdEl = document.getElementById('jobDesc');
const analyzeBtn = document.getElementById('analyzeBtn');

const matchedEl = document.getElementById('matched');
const missingEl = document.getElementById('missing');
const scoreNumEl = document.getElementById('scoreNum');

const ring = document.querySelector('.progress-ring__progress');
const ringBg = document.querySelector('.progress-ring__bg');
const resumePreview = document.getElementById('resumePreview');

/************ Progress Ring setup ************/
const radius = 60;
const circumference = 2 * Math.PI * radius;
ring.style.strokeDasharray = `${circumference} ${circumference}`;
ring.style.strokeDashoffset = `${circumference}`;
ringBg.style.strokeDasharray = `${circumference} ${circumference}`;

/************ Skills, Synonyms & Weights ************/
/* Canonical skills list you want to detect */
const SKILLS = [
  "html","css","javascript","typescript","react","next.js","redux","tailwind","bootstrap",
  "node.js","express","rest","api","graphql","mongodb","mongoose","mysql","postgresql","sql",
  "git","github","gitlab","docker","kubernetes","aws","azure","gcp",
  "jest","react testing library","cypress","webpack","vite","babel",
  "figma","ui/ux","accessibility","seo","sass","less",
];

/* Synonyms mapping to help fuzzy matches (lowercase) */
const SYNONYMS = {
  "javascript": ["js", "ecmascript"],
  "node.js": ["node", "nodejs"],
  "next.js": ["nextjs","next"],
  "react": ["reactjs","react.js"],
  "redux": ["redux toolkit"],
  "rest": ["restful","rest api","restful api"],
  "api": ["apis"],
  "mongodb": ["mongo","mongoose"],
  "postgresql": ["postgres","postgre"],
  "mysql": ["maria db","mariadb"],
  "git": ["git version control"],
  "docker": ["containers","containerization"],
  "kubernetes": ["k8s"],
  "aws": ["amazon web services"],
  "ui/ux": ["ux","ui","user interface","user experience"],
  "css": ["tailwind","bootstrap","sass","less"],
};

/* Weights for scoring (core skills heavier) */
const WEIGHTS = {
  "javascript": 5, "typescript": 4, "react": 5, "next.js": 5, "redux": 3,
  "html": 4, "css": 4, "tailwind": 2, "bootstrap": 1,
  "node.js": 5, "express": 4, "rest": 3, "api": 2, "graphql": 3,
  "mongodb": 3, "mysql": 3, "postgresql": 3, "sql": 2,
  "git": 3, "github": 1, "gitlab": 1,
  "docker": 3, "kubernetes": 3,
  "aws": 3, "azure": 2, "gcp": 2,
  "jest": 2, "react testing library": 2, "cypress": 2,
  "webpack": 1, "vite": 1, "babel": 1,
  "figma": 1, "ui/ux": 2, "accessibility": 2, "seo": 1,
  "sass": 1, "less": 1,
};

/************ Helpers ************/
const normalize = (str) => (str || '')
  .toLowerCase()
  .replace(/[\u2018\u2019]/g,"'")
  .replace(/[^a-z0-9.+/# ]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function textContainsAny(base, variants) {
  return variants.some(v => base.includes(v));
}

/* Build variants for a canonical skill: itself + synonyms */
function variantsFor(skill) {
  const list = [skill];
  if (SYNONYMS[skill]) list.push(...SYNONYMS[skill]);
  return list.map(s => normalize(s));
}

/************ Drag & Drop ************/
browseBtn.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  if (!e.dataTransfer.files?.length) return;
  const file = e.dataTransfer.files[0];
  if (file.type !== 'application/pdf') return alert('Please drop a PDF file.');
  fileInput.files = e.dataTransfer.files;
  fileNameEl.textContent = file.name;
});

fileInput.addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  fileNameEl.textContent = f ? f.name : 'No file selected';
});

/************ PDF Text Extraction ************/
async function extractTextFromPDF(file) {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = async function () {
      try {
        const typedarray = new Uint8Array(this.result);
        const pdf = await pdfjsLib.getDocument(typedarray).promise;
        let text = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const pageText = content.items.map(item => item.str).join(" ");
          text += " " + pageText;
        }
        resolve(text);
      } catch (err) { reject(err); }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

/************ Score Ring Update ************/
function setProgress(percent) {
  const pct = Math.max(0, Math.min(100, percent));
  const offset = circumference - (pct / 100) * circumference;
  ring.style.strokeDashoffset = offset;
  scoreNumEl.textContent = Math.round(pct);
}

/************ Render Pills ************/
function renderPills(container, items, type) {
  container.innerHTML = '';
  if (!items.length) {
    container.innerHTML = `<span class="pill ${type==='good'?'good':'bad'}">None</span>`;
    return;
  }
  items.forEach(s => {
    const el = document.createElement('span');
    el.className = `pill ${type==='good'?'good':'bad'}`;
    el.textContent = s;
    container.appendChild(el);
  });
}

/************ Resume Preview with Highlights ************/
function buildHighlightPreview(text, terms) {
  let previewText = text.slice(0, 1600); // limit preview size
  const escaped = terms
    .filter(Boolean)
    .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return previewText;
  const re = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  return previewText.replace(re, m => `<mark>${m}</mark>`);
}

/************ Analyze ************/
analyzeBtn.addEventListener('click', async () => {
  const file = fileInput.files?.[0];
  const jdRaw = jdEl.value;
  if (!file) return alert('Please upload a PDF resume.');
  if (!jdRaw.trim()) return alert('Please paste a Job Description.');

  const jdText = normalize(jdRaw);

  // Determine which canonical skills actually appear in the JD
  const jdSkills = [];
  SKILLS.forEach(skill => {
    const variants = variantsFor(skill);
    if (textContainsAny(jdText, variants)) jdSkills.push(skill);
  });

  if (!jdSkills.length) {
    setProgress(0);
    matchedEl.innerHTML = '';
    missingEl.innerHTML = '';
    renderPills(matchedEl, [], 'good');
    renderPills(missingEl, [], 'bad');
    resumePreview.innerHTML = 'No recognizable skills found in JD. Try adding tech keywords (e.g., React, Node.js, SQL).';
    return;
  }

  // Extract resume text
  let resumeText = '';
  try {
    resumeText = normalize(await extractTextFromPDF(file));
  } catch (e) {
    console.error(e);
    return alert('Could not read PDF. Try another file.');
  }

  // Match resume against JD-required skills (use synonyms too)
  const matched = [];
  const missing = [];
  jdSkills.forEach(skill => {
    const variants = variantsFor(skill);
    if (textContainsAny(resumeText, variants)) {
      matched.push(skill);
    } else {
      missing.push(skill);
    }
  });

  // Weighted score
  const totalWeight = jdSkills.reduce((sum, s) => sum + (WEIGHTS[s] || 1), 0);
  const matchedWeight = matched.reduce((sum, s) => sum + (WEIGHTS[s] || 1), 0);
  const score = totalWeight ? (matchedWeight / totalWeight) * 100 : 0;

  // Render results
  renderPills(matchedEl, matched, 'good');
  renderPills(missingEl, missing, 'bad');
  setProgress(score);

  // Resume preview with highlights (use matched skills and their synonyms)
  const highlightTerms = [
    ...matched.flatMap(s => variantsFor(s)),
  ];
  resumePreview.innerHTML = buildHighlightPreview(resumeText, highlightTerms);
});

/************ Export Report (PDF) ************/
document.getElementById('downloadReportBtn').addEventListener('click', () => {
  const { jsPDF } = window.jspdf || {};
  if (!jsPDF) return alert('jsPDF failed to load.');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  // Title
  doc.setFont('helvetica','bold'); doc.setFontSize(16);
  doc.text('AI Resume Analyzer Report', 40, 40);

  // Score
  doc.setFont('helvetica','normal'); doc.setFontSize(12);
  const score = document.getElementById('scoreNum').textContent || '0';
  doc.text(`Skill Match Score: ${score}%`, 40, 70);

  // Matched
  doc.setFont('helvetica','bold'); doc.text('Matched Skills:', 40, 100);
  doc.setFont('helvetica','normal');
  const matched = Array.from(document.querySelectorAll('#matched .pill')).map(p => p.textContent).filter(t=>t!=='None');
  doc.text(matched.length ? matched.join(', ') : 'None', 40, 120, { maxWidth: 515 });

  // Missing
  doc.setFont('helvetica','bold'); doc.text('Missing Skills:', 40, 160);
  doc.setFont('helvetica','normal');
  const missing = Array.from(document.querySelectorAll('#missing .pill')).map(p => p.textContent).filter(t=>t!=='None');
  doc.text(missing.length ? missing.join(', ') : 'None', 40, 180, { maxWidth: 515 });

  // Note
  doc.setFont('helvetica','italic'); doc.setTextColor(120);
  doc.text('* Weighted scoring used (core skills carry more weight).', 40, 220);

  doc.save('resume-analysis-report.pdf');
});
