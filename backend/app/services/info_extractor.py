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

    "data structures": "Data Structures",
    "data structure": "Data Structures",
    "testing": "Testing/TDD",
    "tdd": "Testing/TDD",
    "test-driven": "Testing/TDD",
    "test driven": "Testing/TDD",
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
    combined = "\n".join([text, *sections.values()]).lower()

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

_DEGREE = re.compile(
    r"\b(?:[bm]\.?\s?(?:tech|sc|com|e|a)|ph\.?d|mba|bba|mca|bca|bachelor|master|"
    r"doctoral|postgraduate|graduate|diploma|associate|10th|12th|higher secondary|secondary|hsc|ssc)\b", re.I)
_INSTITUTE = re.compile(r"\b(?:university|college|institute|school|academy|IIT|NIT|BITS|VIT|SRM)\b", re.I)
_SCORE = re.compile(r"(?:C?GPA\s*[:=-]?\s*\d+(?:\.\d+)?(?:\s*/\s*\d+(?:\.\d+)?)?|\d+(?:\.\d+)?\s*%)", re.I)
_MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+"
_YEAR = r"(?:19|20)\d{2}"
_DATE = re.compile(rf"\b(?:{_MONTH})?{_YEAR}(?:\s*(?:[-\u2013\u2014]|to)\s*"
                   rf"(?:(?:{_MONTH})?{_YEAR}|present|current|ongoing))?(?:\s*\(expected\))?", re.I)
_MARKERS = " \t\u00b7\u2022\u25cf\u25aa\u25b8\u25ba*-\u2013"
_TRIM = " ,|-\u2013\u2014\u00b7\u2022"


def extract_education(sections: Dict[str, str]) -> List[Dict]:
    """Preserve the institution-first or degree-first ordering of the source."""
    entries = []
    current = {}
    for raw in sections.get("education", "").splitlines():
        line = raw.lstrip(_MARKERS).strip()
        if not line:
            continue
        score = _SCORE.search(line)
        dates = _DATE.findall(line)
        label = _DATE.sub("", _SCORE.sub("", line)).replace("()", "").strip(_TRIM)
        label = re.sub(r"percentage\s*:?", "", label, flags=re.I).strip(_TRIM)
        degree = _DEGREE.search(label)
        school = _INSTITUTE.search(label)
        institution = qualification = ""
        if degree and school and school.start() < degree.start():
            institution, qualification = label[:degree.start()], label[degree.start():]
        elif degree:
            parts = re.split(r"\s+from\s+|\s*\|\s*|\s+[-\u2013\u2014]\s+", label, maxsplit=1, flags=re.I)
            qualification = parts[0]
            if len(parts) > 1:
                institution = parts[1]
            elif school and ", " in label:
                qualification, institution = label.split(", ", 1)
        elif school:
            institution = label
        if (institution and current.get("institution")) or (qualification and current.get("degree")):
            entries.append(current)
            current = {}
        if institution:
            current["institution"] = institution.strip(_TRIM)
        if qualification:
            current["degree"] = qualification.strip(_TRIM)
            field = re.search(r"(?:\bin\s+|,\s*)(.+)", current["degree"], re.I)
            if field:
                current["field"] = field[1]
        if dates:
            current["year"] = re.findall(_YEAR, dates[-1])[-1]
        if score:
            current["score"] = score[0]
        current["raw_line"] = (current.get("raw_line", "") + " " + line).strip()
    if current:
        entries.append(current)
    return [item for item in entries if "degree" in item or "institution" in item]


_ROLE = re.compile(r"\b(?:engineer|developer|analyst|intern|internship|manager|lead|architect|consultant|"
                   r"scientist|researcher|designer|associate|officer|executive|specialist|trainee)\b", re.I)
_TECH = re.compile(r"^(?:technologies|tech stack|built with|developed using|using|stack)\s*[:\-]\s*(.+)", re.I)


def _entries(text: str, projects: bool) -> List[Dict]:
    title = "title" if projects else "role"
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    entries = []
    current = None
    marked = False
    for index, raw in enumerate(lines):
        line = raw.lstrip(_MARKERS)
        if not line:
            continue
        bullet = line != raw
        date = None if bullet else _DATE.search(line)
        heading = _DATE.sub("", line).replace("()", "").strip(_TRIM) if date else line
        tech = _TECH.match(line)
        if tech and current:
            current["technologies"] = tech[1]
            continue
        if projects and current and line.lower() in {"team project", "personal project", "individual project"}:
            current["context"] = line
            continue
        if current and date and (not heading or (
                not current["bullets"] and not current["duration"] and
                (projects or not _ROLE.search(heading)))):
            current["duration"] = date[0]
            if heading:
                current["company"] = heading
            continue
        following = lines[index + 1] if index + 1 < len(lines) else ""
        looks_title = (len(line) < 90 and line[0].isupper() and not line.endswith(".")
                       and not re.match(r"Built |Developed |Implemented |Designed |Created ", line))
        if projects:
            new_heading = not marked or following.startswith(tuple(_MARKERS.strip())) or _DATE.search(following)
        else:
            new_heading = _ROLE.search(line)
        start = not bullet and (not current or date or (looks_title and new_heading))
        if start:
            parts = re.split(r"\s+(?:[-\u2013\u2014]|at|@|\|)\s+", heading, maxsplit=1, flags=re.I)
            company = ""
            if len(parts) == 2 and (not projects or len(parts[1]) < 45):
                heading, company = parts[0], parts[1].split("|")[0].strip()
            current = {title: heading, "company": company, "duration": date[0] if date else "",
                       "bullets": [], "technologies": ""}
            entries.append(current)
            marked = False
        elif current:
            items = current["bullets"]
            if bullet:
                marked = True
                items.append(line)
            elif marked and items:
                items[-1] += " " + line
            elif not projects and not items and not current["company"] and looks_title:
                current["company"] = line
            else:
                items.append(line)
    for entry in entries:
        entry["description"] = " ".join(entry["bullets"])
    return entries


def extract_experience(sections: Dict[str, str]) -> List[Dict]:
    return _entries(sections.get("experience", ""), projects=False)


def extract_projects(sections: Dict[str, str]) -> List[Dict]:
    return _entries(sections.get("projects", ""), projects=True)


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

    lines = [line.strip().lstrip(_MARKERS) for line in cert_text.splitlines()]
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

