export type MatchInput = {
  resumeText: string;
  jobTitle: string;
  jobDescription: string;
};

export type LearningItem = {
  topic: string;
  priority: "High" | "Medium" | "Low";
  why: string;
};

export type MatchOutput = {
  matchScore: number;
  likelihoodBand: "Low" | "Medium" | "High";
  foundSkills: string[];
  missingSkills: string[];
  missingKeywords: string[];
  learningPlan: LearningItem[];
};

/**
 * 1) General English stopwords
 */
const STOPWORDS = new Set([
  "a","an","the","and","or","but","if","then","else","to","of","in","on","for","with","as","by","at",
  "from","is","are","was","were","be","been","being","that","this","these","those","it","its","we",
  "you","your","they","their","i","our","us","will","can","may","might","should","must","not","no",
  "yes","also","more","most","some","any","all","such","than","too","very","into","about","over",
  "under","between","within","across","per","via","etc"
]);

/**
 * 2) Job-post / job-board boilerplate stopwords
 */
const JOB_STOPWORDS = new Set([
  "job","jobs","title","location","locations","remote","hybrid","onsite","on-site","offsite",
  "canada","canadian","toronto","ontario","waterloo","vancouver","montreal","calgary","ottawa",
  "united","states","usa","us","uk","europe","india",
  "salary","compensation","pay","rate","bonus","benefits","hour","hours","hourly","annually","year","years",
  "cad","usd","eur","gbp","dollar","dollars",
  "apply","applying","applicant","application","resume","cv","cover","letter",
  "role","position","opportunity","responsibilities","responsibility",
  "company","client","clients","team","teams",
  "equal","opportunity","employer","accommodation","accommodations","disability","protected",
  "nearsource","indeed","linkedin","adzuna","glassdoor"
]);

/**
 * 3) Extra “generic JD words” that often pollute keyword lists.
 */
const GENERIC_JOB_WORDS = new Set([
  "experience","experienced","ability","responsible","responsibilities","requirement","requirements",
  "qualification","qualifications","skills","skill","strong","knowledge","understanding","work",
  "working","team","teams","collaborate","collaboration","communicate","communication","excellent",
  "develop","development","building","build","design","deliver","deliverables","using","within",
  "including","plus","preferred","nice","must","responsibility","role","position",
  "support","maintain","create","perform","ensure","stakeholders","stakeholder"
]);

/**
 * 4) Skills list + aliases (canonical -> aliases)
 */
const SKILL_ALIASES: Record<string, string[]> = {
  "python": ["python"],
  "javascript": ["javascript", "js"],
  "typescript": ["typescript", "ts"],
  "java": ["java"],
  "c": ["c"],
  "c++": ["c++", "cpp"],
  "c#": ["c#", "csharp"],
  "go": ["go", "golang"],
  "rust": ["rust"],
  "sql": ["sql"],
  "r": ["r"],

  "react": ["react", "reactjs", "react.js"],
  "next.js": ["next", "nextjs", "next.js"],
  "node.js": ["node", "nodejs", "node.js"],
  "express": ["express", "express.js", "expressjs"],
  "flask": ["flask"],
  "django": ["django"],
  "rest api": ["rest", "restful", "rest api", "rest-api"],
  "graphql": ["graphql", "graph ql"],

  "pandas": ["pandas"],
  "numpy": ["numpy"],
  "scikit-learn": ["scikit-learn", "sklearn", "scikit", "sci-kit learn"],
  "tensorflow": ["tensorflow", "tf"],
  "pytorch": ["pytorch", "torch"],
  "power bi": ["power bi", "powerbi"],
  "tableau": ["tableau"],
  "excel": ["excel"],

  "etl": ["etl"],
  "data pipeline": ["data pipeline", "pipelines"],
  "data warehouse": ["data warehouse", "data warehousing", "warehouse"],
  "spark": ["spark", "apache spark"],
  "hadoop": ["hadoop"],
  "airflow": ["airflow", "apache airflow"],

  "aws": ["aws", "amazon web services"],
  "azure": ["azure", "microsoft azure"],
  "gcp": ["gcp", "google cloud", "google cloud platform"],
  "docker": ["docker"],
  "kubernetes": ["kubernetes", "k8s"],
  "ci/cd": ["ci/cd", "cicd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment"],
  "github actions": ["github actions", "gh actions"],

  "unit testing": ["unit testing", "unit tests"],
  "integration testing": ["integration testing", "integration tests"],
  "system design": ["system design", "systems design"],
  "oauth": ["oauth", "oauth2", "oauth 2"],
  "jwt": ["jwt", "json web token"],
  "agile": ["agile"],
  "scrum": ["scrum"]
};

const CANONICAL_SKILLS = Object.keys(SKILL_ALIASES);
const CANONICAL_SKILLS_SET = new Set(CANONICAL_SKILLS);

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeKeepNewlines(text: string) {
  return text
    .toLowerCase()
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[’]/g, "'")
    .trim();
}

/**
 * Count occurrences safely using boundaries that work for c++ / node.js
 */
function countOccurrences(haystack: string, needle: string) {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "g");
  const matches = haystack.match(re);
  return matches ? matches.length : 0;
}

function addFreq(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

/**
 * Tokenization for title/resume overlap (keeps skill punctuation)
 */
function tokenize(text: string) {
  const raw = normalize(text)
    .replace(/[^a-z0-9+\-#.\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const tokens: string[] = [];

  for (const t of raw) {
    if (/^\d+$/.test(t)) continue;
    if (/^\d+(\.\d+)?(k|m|b)?$/.test(t)) continue;
    if (/^(cad|usd|eur|gbp)$/.test(t)) continue;

    if (t.length < 3 && t !== "c" && t !== "r") continue;

    if (STOPWORDS.has(t) || JOB_STOPWORDS.has(t)) continue;

    tokens.push(t);
  }

  return tokens;
}

/**
 * Extract ONLY relevant lines (Requirements/Qualifications/Skills) if possible.
 */
function getRelevantLines(jobDescriptionRaw: string) {
  const text = normalizeKeepNewlines(jobDescriptionRaw);
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

  const goodHeading = /^(requirements|qualifications|skills|must have|what you(?:'|’)ll need|what you will need|nice to have|preferred|responsibilities|what you'll do)\b[:\s-]*/i;
  const badHeading = /^(benefits|compensation|salary|about us|about the company|who we are|eeo|equal opportunity|how to apply)\b/i;

  const kept: string[] = [];
  let capture = false;
  let budget = 0;

  for (const line of lines) {
    if (badHeading.test(line)) {
      capture = false;
      budget = 0;
      continue;
    }
    if (goodHeading.test(line)) {
      capture = true;
      budget = 80; // reduce slightly so huge posts don't dominate
      continue;
    }
    if (capture && budget > 0) {
      kept.push(line);
      budget--;
    }
  }

  if (kept.length >= 5) return kept;

  const fallback = lines.filter(l =>
    /^[-•*]/.test(l) ||
    /\b(must|required|requirements|qualifications|experience with|proficient|familiar)\b/.test(l)
  );

  return fallback.length ? fallback : lines.slice(0, 120);
}

/**
 * Tokenization for keyword extraction (removes generic JD words too)
 */
function tokenizeForKeywords(text: string) {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9+\-#.\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const tokens: string[] = [];
  for (const t of raw) {
    if (/^\d+$/.test(t)) continue;
    if (/^\d+(\.\d+)?(k|m|b)?$/.test(t)) continue;
    if (/^(cad|usd|eur|gbp)$/.test(t)) continue;

    if (t.length < 3 && t !== "c" && t !== "r") continue;

    if (STOPWORDS.has(t)) continue;
    if (JOB_STOPWORDS.has(t)) continue;
    if (GENERIC_JOB_WORDS.has(t)) continue;

    tokens.push(t);
  }
  return tokens;
}

/**
 * Phrase-aware keyword extraction:
 * - focuses on relevant lines
 * - extracts unigrams + bigrams + trigrams
 * - boosts known skills
 */
function extractTopKeywords(jobDescriptionRaw: string, topN = 25) {
  const lines = getRelevantLines(jobDescriptionRaw);

  const freq = new Map<string, number>();

  for (const line of lines) {
    const isBullet = /^[-•*]/.test(line);
    const weight = isBullet ? 2 : 1;

    const tokens = tokenizeForKeywords(line);

    // unigrams
    for (const t of tokens) addFreq(freq, t, weight);

    // bigrams/trigrams
    for (let i = 0; i < tokens.length - 1; i++) {
      addFreq(freq, `${tokens[i]} ${tokens[i + 1]}`, weight);
      if (i < tokens.length - 2) {
        addFreq(freq, `${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`, weight);
      }
    }
  }

  // boost canonical skills based on alias mentions in the raw job text
  const jd = normalize(jobDescriptionRaw);
  for (const canonical of CANONICAL_SKILLS) {
    const aliases = SKILL_ALIASES[canonical] ?? [canonical];
    const mentions = aliases.reduce((acc, a) => acc + countOccurrences(jd, a), 0);
    if (mentions > 0) {
      addFreq(freq, canonical, 10 * mentions);
    }
  }

  // sort + filter
  const candidates = [...freq.entries()]
    .filter(([k]) => {
      if (k.length < 3) return false;

      const parts = k.split(" ");
      if (parts.some(p => JOB_STOPWORDS.has(p) || STOPWORDS.has(p))) return false;

      const genericCount = parts.filter(p => GENERIC_JOB_WORDS.has(p)).length;
      if (genericCount >= Math.ceil(parts.length / 2)) return false;

      return true;
    })
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN * 2)
    .map(([k]) => k);

  // Dedupe: prefer phrases over single words, and prefer canonical skills
  const out: string[] = [];
  for (const k of candidates) {
    const parts = k.split(" ");
    if (parts.length === 1) {
      if (out.some(x => x.includes(`${k} `) || x.includes(` ${k}`))) continue;
    }

    if (CANONICAL_SKILLS_SET.has(k)) {
      if (!out.includes(k)) out.push(k);
      continue;
    }

    if (!out.includes(k)) out.push(k);
    if (out.length >= topN) break;
  }

  return out.slice(0, topN);
}

function band(score: number): "Low" | "Medium" | "High" {
  if (score >= 75) return "High";
  if (score >= 45) return "Medium";
  return "Low";
}

/**
 * Find skills by checking aliases. Returns canonical skill names.
 */
function extractSkills(text: string) {
  const t = normalize(text);
  const found: string[] = [];

  for (const canonical of CANONICAL_SKILLS) {
    const aliases = SKILL_ALIASES[canonical] ?? [canonical];
    const hits = aliases.reduce((acc, a) => acc + countOccurrences(t, a), 0);
    if (hits > 0) found.push(canonical);
  }

  return found;
}

/**
 * MAIN: match resume to job
 */
export function matchResumeToJob(input: MatchInput): MatchOutput {
  const resumeRaw = input.resumeText;
  const resume = normalize(resumeRaw);
  const jobDescRaw = input.jobDescription;
  const jobDesc = normalize(jobDescRaw);
  const title = normalize(input.jobTitle);

  // 1) Skills found in job title/description
  const jobSkills = Array.from(new Set([
    ...extractSkills(jobDescRaw),
    ...extractSkills(title),
  ]));

  const foundSkills = jobSkills.filter((s) =>
    (SKILL_ALIASES[s] ?? [s]).some(a => countOccurrences(resume, a) > 0)
  );

  const missingSkills = jobSkills.filter((s) => !foundSkills.includes(s));

  // If there are almost no skills, don't punish too hard
  const skillMatch =
    jobSkills.length === 0 ? 0.5 :
    jobSkills.length <= 3 ? (foundSkills.length + 0.5) / (jobSkills.length + 0.5) :
    foundSkills.length / jobSkills.length;

  // 2) Keywords from requirements/bullets
  const topKeywords = extractTopKeywords(jobDescRaw, 25);

  const keywordHits = topKeywords.filter((k) => countOccurrences(resume, k) > 0);

  const keywordMatch = topKeywords.length === 0
    ? 0.5
    : keywordHits.length / topKeywords.length;

  const missingKeywords = topKeywords
    .filter((k) => !keywordHits.includes(k))
    .slice(0, 15);

  // 3) Title overlap (small weight)
  const titleTokens = tokenize(title);
  const resumeTokens = new Set(tokenize(resume));
  const overlap = titleTokens.filter((w) => resumeTokens.has(w)).length;
  const titleMatch = titleTokens.length === 0 ? 0.5 : overlap / titleTokens.length;

  // 4) Score weights (slightly more weight on skills than in your original)
  const rawScore = 80 * skillMatch + 15 * keywordMatch + 5 * titleMatch;
  const clampedScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  // 5) Learning plan
  const learningPlan: LearningItem[] = [];

  // High‑impact missing skills
  for (const s of missingSkills.slice(0, 8)) {
    const aliases = SKILL_ALIASES[s] ?? [s];
    const mentions =
      aliases.reduce((acc, a) => acc + countOccurrences(jobDesc, a), 0) +
      aliases.reduce((acc, a) => acc + countOccurrences(title, a), 0);

    learningPlan.push({
      topic: s,
      priority: mentions >= 3 ? "High" : "Medium",
      why: `Mentioned ${mentions} time${mentions === 1 ? "" : "s"} in the posting title/description but not in your resume.`,
    });
  }

  // Lower‑priority conceptual keywords
  for (const k of missingKeywords.slice(0, 8)) {
    learningPlan.push({
      topic: k,
      priority: "Low",
      why: "Frequently used in the requirements section. If you already have this experience, consider adding concrete examples.",
    });
  }

  return {
    matchScore: clampedScore,
    likelihoodBand: band(clampedScore),
    foundSkills,
    missingSkills,
    missingKeywords,
    learningPlan,
  };
}
