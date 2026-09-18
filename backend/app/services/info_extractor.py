"""
Info Extractor — Member 3: Resume Parsing + ATS Scoring
=========================================================
Extracts structured information from detected resume sections.

Extracted items:
    skills        → List[str]
    education     → List[dict]
    experience    → List[dict]
    projects      → List[dict]
    certifications→ List[str]

Design principles:
    - Only extract information present in the text (no hallucination).
    - Normalise skill names using a canonical skill map.
    - Deduplicate skills after normalisation.
    - Education/experience/projects are extracted as best-effort structured
      dicts; missing fields are omitted rather than filled with placeholders.
"""

import re
from typing import Any, Dict, List, Optional

# ---------------------------------------------------------------------------
# Skill normalisation map
# key   = lowercase variant found in text
# value = canonical display name
#
# Rule: only include variants with realistic chance of appearing in a resume.
# Do NOT over-generalise (e.g., "py" → "Python" would be too aggressive).
# ---------------------------------------------------------------------------
SKILL_NORMALIZATION: Dict[str, str] = {
    # Python ecosystem
    "python": "Python",
    "python3": "Python",
    "python 3": "Python",

    # JavaScript / Node
    "javascript": "JavaScript",
    "js": "JavaScript",
    "node.js": "Node.js",
    "node js": "Node.js",
    "nodejs": "Node.js",
    "node": "Node.js",

    # TypeScript
    "typescript": "TypeScript",
    "ts": "TypeScript",

    # React
    "react": "React",
    "react.js": "React",
    "reactjs": "React",
    "react js": "React",

    # Vue / Angular
    "vue": "Vue.js",
    "vue.js": "Vue.js",
    "vuejs": "Vue.js",
    "angular": "Angular",
    "angularjs": "Angular",
    "angular.js": "Angular",

    # Backend frameworks
    "fastapi": "FastAPI",
    "fast api": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "express": "Express.js",
    "express.js": "Express.js",
    "expressjs": "Express.js",
    "spring": "Spring",
    "spring boot": "Spring Boot",
    "springboot": "Spring Boot",

    # Databases
    "sql": "SQL",
    "mysql": "MySQL",
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "sqlite": "SQLite",
    "mongodb": "MongoDB",
    "mongo": "MongoDB",
    "redis": "Redis",
    "cassandra": "Cassandra",
    "elasticsearch": "Elasticsearch",
    "firebase": "Firebase",

    # Data science / ML
    "machine learning": "Machine Learning",
    "ml": "Machine Learning",
    "deep learning": "Deep Learning",
    "dl": "Deep Learning",
    "nlp": "NLP",
    "natural language processing": "NLP",
    "data science": "Data Science",
    "data analysis": "Data Analysis",
    "data analytics": "Data Analysis",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "scikit-learn": "scikit-learn",
    "sklearn": "scikit-learn",
    "tensorflow": "TensorFlow",
    "keras": "Keras",
    "pytorch": "PyTorch",
    "torch": "PyTorch",

    # APIs
    "rest api": "REST API",
    "rest apis": "REST API",
    "restful api": "REST API",
    "restful apis": "REST API",
    "restful": "REST API",
    "graphql": "GraphQL",
    "grpc": "gRPC",

    # DevOps / Cloud
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "aws": "AWS",
    "amazon web services": "AWS",
    "gcp": "GCP",
    "google cloud": "GCP",
    "google cloud platform": "GCP",
    "azure": "Azure",
    "microsoft azure": "Azure",
    "terraform": "Terraform",
    "ansible": "Ansible",
    "jenkins": "Jenkins",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "github actions": "GitHub Actions",
    "gitlab ci": "GitLab CI",

    # Version control
    "git": "Git",
    "github": "GitHub",
    "gitlab": "GitLab",
    "bitbucket": "Bitbucket",

    # Java & JVM
    "java": "Java",
    "kotlin": "Kotlin",
    "scala": "Scala",

    # C-family
    "c": "C",
    "c++": "C++",
    "cpp": "C++",
    "c#": "C#",
    "csharp": "C#",

    # Go / Rust / others
    "go": "Go",
    "golang": "Go",
    "rust": "Rust",
    "ruby": "Ruby",
    "rails": "Ruby on Rails",
    "ruby on rails": "Ruby on Rails",
    "php": "PHP",
    "swift": "Swift",
    "dart": "Dart",
    "flutter": "Flutter",

    # System design & architecture
    "system design": "System Design",
    "microservices": "Microservices",
    "micro services": "Microservices",
    "distributed systems": "Distributed Systems",
    "event-driven": "Event-Driven Architecture",
    "message queue": "Message Queue",
    "kafka": "Kafka",
    "rabbitmq": "RabbitMQ",

    # Frontend
    "html": "HTML",
    "html5": "HTML",
    "css": "CSS",
    "css3": "CSS",
    "tailwind": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "sass": "Sass",
    "scss": "Sass",
    "bootstrap": "Bootstrap",
    "webpack": "Webpack",
    "vite": "Vite",

    # Data / BI
    "tableau": "Tableau",
    "power bi": "Power BI",
    "powerbi": "Power BI",
    "excel": "Excel",
    "r": "R",

    # Testing
    "pytest": "pytest",
    "jest": "Jest",
    "selenium": "Selenium",
    "cypress": "Cypress",

    # Other
    "linux": "Linux",
    "unix": "Linux",
    "bash": "Bash",
    "shell": "Shell Scripting",
    "shell scripting": "Shell Scripting",
    "agile": "Agile",
    "scrum": "Scrum",
    "jira": "Jira",
    "figma": "Figma",
    "photoshop": "Photoshop",
}

# Skills to look for when scanning free-form text (checked in order)
# We match against the full text as well as individual tokens.
_SKILL_PATTERNS = list(SKILL_NORMALIZATION.keys())
# Sort by length descending so multi-word phrases are matched before substrings
_SKILL_PATTERNS.sort(key=len, reverse=True)


def _normalise_skill(raw: str) -> Optional[str]:
    """Return canonical skill name or None if not in our map."""
    key = raw.strip().lower()
    return SKILL_NORMALIZATION.get(key)


def extract_skills(text: str, sections: Dict[str, str]) -> List[str]:
    """
    Extract skills from the resume.

    Strategy:
    1. Parse the 'skills' section first (most reliable source).
    2. Scan the full resume text for skill pattern matches to catch skills
       mentioned inline in experience/projects sections.
    3. Normalise and deduplicate.

    Only returns skills found in our normalisation map — does not invent skills.
    """
    # Combine skills section (high weight) + full text (supplemental)
    skills_text = sections.get("skills", "")
    full_text = "\n".join(sections.values())
    combined = (skills_text + "\n" + full_text).lower()

    found: set[str] = set()

    for pattern in _SKILL_PATTERNS:
        # Match whole word / phrase to avoid "go" matching "google", etc.
        escaped = re.escape(pattern)
        # For single-word patterns require word boundaries; for phrases, check surroundings
        if ' ' in pattern:
            regex = re.compile(r'(?<![a-z])' + escaped + r'(?![a-z])', re.IGNORECASE)
        else:
            regex = re.compile(r'\b' + escaped + r'\b', re.IGNORECASE)

        if regex.search(combined):
            canonical = SKILL_NORMALIZATION.get(pattern)
            if canonical:
                found.add(canonical)

    # Sort for deterministic output
    return sorted(found)


# ---------------------------------------------------------------------------
# Education extraction
# ---------------------------------------------------------------------------

_DEGREE_KEYWORDS = [
    "b.tech", "btech", "b.e", "be ", "b.sc", "bsc", "b.com", "bcom",
    "m.tech", "mtech", "m.sc", "msc", "m.e", "me ", "mba", "bba",
    "b.a", "ba ", "m.a", "ma ", "ph.d", "phd", "doctoral",
    "bachelor", "master", "graduate", "postgraduate", "diploma",
    "associate", "10th", "12th", "higher secondary", "secondary",
]

_YEAR_PATTERN = re.compile(r'\b(19|20)\d{2}\b')

def _looks_like_education_line(line: str) -> bool:
    lower = line.lower()
    return any(kw in lower for kw in _DEGREE_KEYWORDS)


def extract_education(sections: Dict[str, str]) -> List[Dict]:
    """
    Extract education entries from the 'education' section.

    Returns list of dicts with keys: degree, field, institution, year.
    Only populated keys that can be reliably inferred from the text.
    """
    edu_text = sections.get("education", "")
    if not edu_text.strip():
        return []

    entries = []
    lines = [l.strip() for l in edu_text.split('\n') if l.strip()]

    # Simple heuristic: group consecutive non-blank lines into entries
    # Each entry starts with a degree/qualification keyword line
    current: Optional[Dict] = None

    for line in lines:
        if _looks_like_education_line(line):
            if current:
                entries.append(current)
            current = {"raw": line}
        else:
            if current:
                current["raw"] = current["raw"] + " " + line

    if current:
        entries.append(current)

    # Try to parse structured fields from each entry's raw text
    structured = []
    for entry in entries:
        raw = entry["raw"]
        parsed: Dict = {}

        # Year
        years = _YEAR_PATTERN.findall(raw)
        if years:
            parsed["year"] = years[-1]  # take the most recent year

        # Degree keyword detection
        lower_raw = raw.lower()
        degree_found = None
        for kw in ["ph.d", "phd", "doctoral", "m.tech", "mtech", "mba", "bba",
                   "m.sc", "msc", "m.e", "master", "postgraduate",
                   "b.tech", "btech", "b.sc", "bsc", "b.e", "be",
                   "b.com", "bcom", "bachelor", "graduate",
                   "diploma", "associate", "12th", "10th",
                   "higher secondary", "secondary"]:
            if kw in lower_raw:
                degree_found = kw.upper().replace(".", "")
                break

        if degree_found:
            parsed["degree"] = degree_found

        # Try to extract field of study (after "in" or "of")
        in_match = re.search(r'\bin\s+([A-Za-z\s&]+?)(?:\s*[-,\(]|$)', raw, re.IGNORECASE)
        if in_match:
            field = in_match.group(1).strip()
            if len(field) > 2:
                parsed["field"] = field.title()

        # Institution: look for University / College / Institute / School keywords
        inst_match = re.search(
            r'([A-Za-z\s\(\)]+(?:University|College|Institute|School|Academy|IIT|NIT|BITS|VIT|SRM)[A-Za-z\s,\.]*)',
            raw, re.IGNORECASE
        )
        if inst_match:
            parsed["institution"] = inst_match.group(0).strip().title()

        if parsed:
            parsed.setdefault("raw_line", raw)
            structured.append(parsed)

    return structured


# ---------------------------------------------------------------------------
# Experience extraction
# ---------------------------------------------------------------------------

_ROLE_KEYWORDS = [
    "engineer", "developer", "analyst", "intern", "manager", "lead",
    "architect", "consultant", "scientist", "researcher", "designer",
    "associate", "officer", "executive", "specialist", "trainee",
]

_DURATION_PATTERN = re.compile(
    r'(?:'
    r'(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
    r'\s*[\-–—]\s*'
    r'(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d{4}\s*[\-–—]\s*(?:\d{4}|present|current|till date|ongoing)'
    r')',
    re.IGNORECASE
)


def _looks_like_role_line(line: str) -> bool:
    lower = line.lower()
    return any(kw in lower for kw in _ROLE_KEYWORDS)


def extract_experience(sections: Dict[str, str]) -> List[Dict]:
    """
    Extract work experience / internship entries.

    Returns list of dicts: {company, role, duration, description}.
    """
    exp_text = sections.get("experience", "")
    if not exp_text.strip():
        return []

    lines = [l.strip() for l in exp_text.split('\n') if l.strip()]
    entries = []
    current: Optional[Dict] = None

    for line in lines:
        duration_match = _DURATION_PATTERN.search(line)
        if _looks_like_role_line(line) or duration_match:
            if current:
                entries.append(current)
            current = {
                "role": line if _looks_like_role_line(line) else "",
                "duration": duration_match.group(0) if duration_match else "",
                "description": "",
            }
        else:
            if current:
                # Accumulate description
                if current["description"]:
                    current["description"] += " " + line
                else:
                    # If role is empty, first non-role line might be company
                    if not current.get("company") and len(line) < 60:
                        current["company"] = line
                    else:
                        current["description"] += line

    if current:
        entries.append(current)

    # Clean up empty strings
    return [
        {k: v for k, v in e.items() if v}
        for e in entries
    ]


# ---------------------------------------------------------------------------
# Project extraction
# ---------------------------------------------------------------------------

_TECH_PATTERN = re.compile(
    r'(?:Technologies?|Tech Stack|Built with|Developed using|Using|Stack)\s*[:\-]\s*(.+)',
    re.IGNORECASE
)


def extract_projects(sections: Dict[str, str]) -> List[Dict]:
    """
    Extract project entries from the 'projects' section.

    Returns list of dicts: {title, description, technologies}.
    """
    proj_text = sections.get("projects", "")
    if not proj_text.strip():
        return []

    lines = [l.strip() for l in proj_text.split('\n') if l.strip()]
    entries = []
    current: Optional[Dict] = None

    for line in lines:
        # A project title is usually a short line that doesn't start with bullet
        is_bullet = line.startswith(('•', '-', '*', '·', '–', '►', '▸'))
        if not is_bullet and len(line) < 80 and not line[0].islower():
            # Likely a project title
            if current:
                entries.append(current)
            current = {"title": line, "description": "", "technologies": ""}
        else:
            if current:
                tech_match = _TECH_PATTERN.search(line)
                if tech_match:
                    current["technologies"] = tech_match.group(1).strip()
                else:
                    desc_line = line.lstrip('•-*·–►▸ ')
                    if current["description"]:
                        current["description"] += " " + desc_line
                    else:
                        current["description"] = desc_line

    if current:
        entries.append(current)

    return [
        {k: v for k, v in e.items() if v}
        for e in entries
    ]


# ---------------------------------------------------------------------------
# Certification extraction
# ---------------------------------------------------------------------------

def extract_certifications(sections: Dict[str, str]) -> List[str]:
    """
    Extract certification names from the 'certifications' section.

    Returns a deduplicated list of certification/course names.
    """
    cert_text = sections.get("certifications", "")
    if not cert_text.strip():
        return []

    lines = [l.strip().lstrip('•-*·–►▸ ') for l in cert_text.split('\n') if l.strip()]
    # Deduplicate while preserving order
    seen: set[str] = set()
    certs = []
    for line in lines:
        low = line.lower()
        if low not in seen and len(line) > 2:
            seen.add(low)
            certs.append(line)
    return certs


# ---------------------------------------------------------------------------
# Contact information extraction
# ---------------------------------------------------------------------------

_EMAIL_PATTERN = re.compile(
    r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}',
    re.IGNORECASE,
)

_PHONE_PATTERN = re.compile(
    r'(?:\+\d{1,3}[\s\-]?)?(?:\(?\d{2,5}\)?[\s\-]?)?\d{3,5}[\s\-]?\d{3,5}'
)

_YEAR_RANGE_PATTERN = re.compile(
    r'^(?:19|20)\d{2}\s*[\-–—]\s*(?:19|20)\d{2}$'
)

_LINK_PATTERN = re.compile(
    r'(?:https?://[^\s,;"\'<>]+|'
    r'(?:www\.)?linkedin\.com/(?:in|pub)/[a-zA-Z0-9_\-\.]+/?|'
    r'(?:www\.)?github\.com/[a-zA-Z0-9_\-\.]+/?'
    r')',
    re.IGNORECASE,
)


def extract_contact_info(text: str) -> Dict[str, Any]:
    """
    Extract structured contact details (email, phone, professional links) from resume text.

    Args:
        text: Raw or cleaned resume text.

    Returns:
        {
            "email": Optional[str],
            "phone": Optional[str],
            "links": List[str],
        }
    """
    if not text:
        return {"email": None, "phone": None, "links": []}

    # 1. Email extraction
    email_match = _EMAIL_PATTERN.search(text)
    email: Optional[str] = email_match.group(0).rstrip('.,;') if email_match else None

    # 2. Phone extraction
    phone: Optional[str] = None
    for match in _PHONE_PATTERN.finditer(text):
        candidate = match.group(0).strip().rstrip('.,;')
        digits_count = sum(c.isdigit() for c in candidate)
        if 7 <= digits_count <= 15 and not _YEAR_RANGE_PATTERN.match(candidate):
            phone = candidate
            break

    # 3. Professional links extraction (LinkedIn, GitHub, and general URLs)
    seen_links: set[str] = set()
    links: List[str] = []
    for match in _LINK_PATTERN.finditer(text):
        link = match.group(0).strip().rstrip('.,;)\'">')
        low = link.lower()
        if low not in seen_links:
            seen_links.add(low)
            links.append(link)

    return {
        "email": email,
        "phone": phone,
        "links": links,
    }


# ---------------------------------------------------------------------------
# Convenience: extract everything at once
# ---------------------------------------------------------------------------

def extract_all(cleaned_text: str, sections: Dict[str, str]) -> Dict:
    """
    Run all extractors and return a unified structured dict.

    Args:
        cleaned_text: Full cleaned resume text.
        sections:     Section dict from detect_sections().

    Returns:
        {
            "skills":         List[str],
            "education":      List[dict],
            "experience":     List[dict],
            "projects":       List[dict],
            "certifications": List[str],
            "contact_info":   Dict[str, Any],
        }
    """
    return {
        "skills":         extract_skills(cleaned_text, sections),
        "education":      extract_education(sections),
        "experience":     extract_experience(sections),
        "projects":       extract_projects(sections),
        "certifications": extract_certifications(sections),
        "contact_info":   extract_contact_info(cleaned_text),
    }

