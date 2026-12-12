"""
Generate test data for Prep-Pilot evaluation:
- Diverse resume file formats (PDF single-col, PDF two-col, DOCX table-based, PDF scanned image)
- Diverse job descriptions (Backend, Frontend, Full Stack, DevOps, Data Analyst, Content/Marketing)
- Candidate resume text corpus for ATS ablation and determinism tests
"""

import io
import json
import os
import fitz  # PyMuPDF
from docx import Document

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
os.makedirs(DATA_DIR, exist_ok=True)

# ---------------------------------------------------------------------------
# 1. Job Descriptions Corpus
# ---------------------------------------------------------------------------
JOB_DESCRIPTIONS = {
    "backend_engineer": {
        "title": "Senior Backend Engineer",
        "text": """
We are looking for a Senior Backend Engineer to join our core infrastructure team.
Requirements:
- Strong proficiency in Python, FastAPI, Django, and SQL.
- Deep experience with PostgreSQL, Redis, and Database Optimization.
- Hands-on expertise with REST API development, Microservices, and System Design.
- Familiarity with Docker, Kubernetes, CI/CD, and Linux environments.
- Bachelor's degree in Computer Science, B.Tech, or equivalent. Minimum 2 years experience.
Preferred Skills:
- Experience with Kafka, Message Queue, AWS, and Distributed Systems.
- Unit testing with pytest and automated deployment pipelines.
"""
    },
    "frontend_developer": {
        "title": "Frontend React Developer",
        "text": """
We are seeking a talented Frontend React Developer to build responsive user interfaces.
Requirements:
- Solid experience with React, JavaScript, TypeScript, HTML, and CSS.
- Familiarity with Tailwind CSS, Bootstrap, and modern frontend state management.
- Integration experience with REST APIs and GraphQL.
- Working knowledge of Git, GitHub, and Agile methodologies.
Preferred Skills:
- Exposure to Next.js, Vite, Jest, and UI/UX prototyping in Figma.
- Experience with web performance optimization.
"""
    },
    "devops_engineer": {
        "title": "DevOps & Cloud Engineer",
        "text": """
Seeking a Cloud DevOps Engineer to scale our cloud platforms.
Requirements:
- Strong knowledge of Docker, Kubernetes, Linux, and Shell Scripting.
- Expertise in AWS, GCP, Terraform, and CI/CD automation with GitHub Actions.
- Experience managing PostgreSQL databases, monitoring, and networking protocols.
Preferred Skills:
- Python scripting, Ansible, and security compliance automation.
"""
    },
    "data_analyst": {
        "title": "Data Analyst",
        "text": """
Seeking a Data Analyst to interpret large-scale operational data.
Requirements:
- Proficient in SQL, Python, Excel, and Data Analysis.
- Strong grounding in Quantitative techniques, statistics, and business reporting.
- Experience creating dashboards in Tableau or Power BI.
Preferred Skills:
- Familiarity with Pandas, NumPy, Machine Learning concepts, and R.
"""
    },
    "marketing_writer": {
        "title": "Content Writer & Communications Lead",
        "text": """
Looking for an experienced Content Writer to lead communications.
Requirements:
- Exceptional English verbal ability, grammar, article writing, and proofreading.
- Experience in digital marketing, social media copy, and stakeholder presentations.
- Collaboration with customer support and sales teams.
Preferred Skills:
- Basic understanding of SEO, creative storytelling, and public relations.
"""
    }
}

with open(os.path.join(DATA_DIR, "job_descriptions.json"), "w", encoding="utf-8") as f:
    json.dump(JOB_DESCRIPTIONS, f, indent=2)

# ---------------------------------------------------------------------------
# 2. Resumes Text Corpus (Real-world style plaintext)
# ---------------------------------------------------------------------------
RESUME_TEXTS = {
    "candidate_backend": """
Arjun Sharma
Email: arjun.sharma.dev@example.com | Phone: +91-9876543210
LinkedIn: https://linkedin.com/in/arjun-sharma-backend | GitHub: https://github.com/arjunsharma-dev

SUMMARY
Results-oriented Software Engineer with 2+ years of experience in backend development, distributed systems, and scalable APIs using Python and PostgreSQL.

SKILLS
Programming Languages: Python, JavaScript, SQL, C++
Backend & Frameworks: FastAPI, Django, REST API, Microservices
Databases & Caching: PostgreSQL, Redis, MySQL
Cloud & DevOps: Docker, Linux, Git, GitHub Actions, CI/CD
Architecture & Tools: System Design, OOP, pytest

WORK EXPERIENCE
Software Engineer | AlphaCloud Tech | 2024 - Present
- Designed and built microservices using FastAPI and PostgreSQL handling 50,000 daily requests.
- Integrated Redis caching layer reducing database latency by 45%.
- Implemented CI/CD pipelines using GitHub Actions and containerized services using Docker.

Junior Backend Developer | ByteWave Solutions | 2023 - 2024
- Built REST APIs in Django for order processing and inventory management.
- Optimized slow SQL queries and created database indexes, improving query performance by 30%.

PROJECTS
Distributed Task Queue | Technologies: Python, Redis, Docker
- Built an asynchronous task distribution system processing batch analytics jobs.
- Implemented retry policies and dead-letter queues ensuring 99.9% task delivery.

Real-Time Chat Microservice | Technologies: FastAPI, PostgreSQL, WebSockets
- Developed a high-concurrency chat service supporting multi-room messaging with persistent message history.

EDUCATION
B.Tech in Computer Science and Engineering | National Institute of Technology | 2019 - 2023
CGPA: 8.6 / 10.0

CERTIFICATIONS
- AWS Certified Cloud Practitioner
- Professional Python Developer Certification
""",
    "candidate_frontend": """
Priya Patel
Email: priya.patel.ui@example.com | Phone: +91-9123456789
LinkedIn: https://linkedin.com/in/priya-patel-frontend | GitHub: https://github.com/priyapatel-ui

SUMMARY
Frontend Engineer with strong foundation in React, JavaScript, TypeScript, and modern UI engineering.

SKILLS
Frontend: React, JavaScript, TypeScript, HTML, CSS, Tailwind CSS, Bootstrap, Vite
Tools & Testing: Git, GitHub, Figma, Jest, Webpack
Backend Basics: REST API, Node.js

WORK EXPERIENCE
Frontend Developer | WebVibe Studio | 2023 - Present
- Developed modular React components for an enterprise analytics dashboard.
- Redesigned user interfaces using Tailwind CSS improving Core Web Vitals and load speeds.
- Integrated REST APIs with responsive error handling and client-side caching.

PROJECTS
Interactive Portfolio Studio | Technologies: React, Tailwind CSS, Vite
- Designed and launched responsive personal portfolio application with dark mode theme.

E-Commerce Storefront | Technologies: React, TypeScript, Redux
- Built dynamic product catalog with search, facet filtering, and cart checkout flow.

EDUCATION
B.Tech in Information Technology | Delhi Technological University | 2019 - 2023
CGPA: 8.4 / 10.0

CERTIFICATIONS
- Meta Frontend Developer Professional Certificate
""",
    "candidate_fresher": """
Rahul Verma
Email: rahul.verma.student@example.com | Phone: +91-9988776655
LinkedIn: https://linkedin.com/in/rahul-verma-eng | GitHub: https://github.com/rahulverma-student

CAREER OBJECTIVE
Passionate fresher seeking a Software Engineer position to leverage strong problem solving, data structures, and Python development skills.

SKILLS
Programming Languages: Python, Java, SQL, C
Web & Frameworks: HTML, CSS, JavaScript, Flask
Core Concepts: Data Structures, Algorithms, OOP, DBMS

ACADEMIC PROJECTS
Online Placement Portal | Technologies: Python, Flask, SQLite
- Created an end-to-end placement portal allowing students to register and recruiters to schedule tests.
- Designed database schemas and authentication modules.

Algorithm Visualizer | Technologies: JavaScript, HTML, CSS
- Built interactive visualizer for pathfinding and sorting algorithms including Dijkstra and QuickSort.

EDUCATION
B.Tech in Computer Science | Vellore Institute of Technology | 2020 - 2024
CGPA: 8.8 / 10.0

ACHIEVEMENTS
- Solved 400+ algorithmic problems on LeetCode and CodeChef.
- Finalist in National College Hackathon 2023.
"""
}

with open(os.path.join(DATA_DIR, "resumes_corpus.json"), "w", encoding="utf-8") as f:
    json.dump(RESUME_TEXTS, f, indent=2)

# ---------------------------------------------------------------------------
# 3. Create Binary Test Files (PDFs & DOCX)
# ---------------------------------------------------------------------------

# Format 1: Single-Column PDF (Clean Text)
def create_single_col_pdf():
    doc = fitz.open()
    page = doc.new_page()
    text = RESUME_TEXTS["candidate_backend"]
    rect = fitz.Rect(50, 50, 550, 750)
    page.insert_textbox(rect, text, fontsize=10, fontname="helv")
    pdf_path = os.path.join(DATA_DIR, "resume_single_col.pdf")
    doc.save(pdf_path)
    doc.close()
    print("Created:", pdf_path)

# Format 2: Two-Column PDF
def create_two_col_pdf():
    doc = fitz.open()
    page = doc.new_page()
    col1_text = """Arjun Sharma
arjun.sharma@example.com
+91-9876543210
linkedin.com/in/arjun-dev

SKILLS
Python, SQL, FastAPI
PostgreSQL, Redis
Docker, Linux, Git
System Design, OOP
CI/CD, REST API

EDUCATION
B.Tech Computer Science
NIT Trichy (2019-2023)
CGPA: 8.6

CERTIFICATIONS
AWS Cloud Practitioner
Python Certified
"""
    col2_text = """PROFESSIONAL SUMMARY
Senior Backend Engineer with experience designing scalable microservices and APIs.

WORK EXPERIENCE
Software Engineer | AlphaCloud (2024 - Present)
- Built FastAPI microservices serving 50k requests daily.
- Integrated Redis cache reducing latency by 45%.
- Implemented Docker containers and CI/CD pipelines.

Junior Developer | ByteWave (2023 - 2024)
- Developed Django REST APIs for order management.
- Optimized SQL database queries and indexes.

PROJECTS
Distributed Task Queue (Python, Redis, Docker)
- Asynchronous task processing queue with retry policies.

Chat Microservice (FastAPI, PostgreSQL)
- High concurrency WebSocket chat system with database storage.
"""
    rect1 = fitz.Rect(40, 50, 220, 750)
    rect2 = fitz.Rect(240, 50, 560, 750)
    page.insert_textbox(rect1, col1_text, fontsize=9, fontname="helv")
    page.insert_textbox(rect2, col2_text, fontsize=9, fontname="helv")
    pdf_path = os.path.join(DATA_DIR, "resume_two_col.pdf")
    doc.save(pdf_path)
    doc.close()
    print("Created:", pdf_path)

# Format 3: Table-Based DOCX
def create_table_docx():
    doc = Document()
    doc.add_heading("Arjun Sharma", 0)
    doc.add_paragraph("Email: arjun.sharma.table@example.com | Phone: +91-9876543210")
    doc.add_paragraph("LinkedIn: https://linkedin.com/in/arjun-sharma-table | GitHub: https://github.com/arjunsharma-table")
    
    doc.add_heading("Professional Summary", level=1)
    doc.add_paragraph("Experienced backend engineer skilled in building microservices and relational databases.")

    doc.add_heading("Technical Skills", level=1)
    table_skills = doc.add_table(rows=1, cols=2)
    hdr_cells = table_skills.rows[0].cells
    hdr_cells[0].text = "Category"
    hdr_cells[1].text = "Skills"
    
    data = [
        ("Languages & Backend", "Python, SQL, FastAPI, Django, REST API"),
        ("Databases & Cache", "PostgreSQL, MySQL, Redis"),
        ("DevOps & System", "Docker, Kubernetes, Linux, Git, System Design")
    ]
    for cat, sks in data:
        row_cells = table_skills.add_row().cells
        row_cells[0].text = cat
        row_cells[1].text = sks

    doc.add_heading("Work Experience", level=1)
    doc.add_paragraph("Software Engineer at AlphaCloud Tech (2024 - Present)")
    doc.add_paragraph("• Architected FastAPI microservices handling 50,000 requests per day.")
    doc.add_paragraph("• Configured Redis caching to optimize database queries.")

    doc.add_heading("Projects", level=1)
    table_proj = doc.add_table(rows=1, cols=2)
    hdr_p = table_proj.rows[0].cells
    hdr_p[0].text = "Project Name"
    hdr_p[1].text = "Description & Technologies"
    row1 = table_proj.add_row().cells
    row1[0].text = "Distributed Task Queue"
    row1[1].text = "Asynchronous task pipeline built using Python, Redis, and Docker."
    row2 = table_proj.add_row().cells
    row2[0].text = "Real-Time Chat"
    row2[1].text = "WebSocket microservice built with FastAPI and PostgreSQL."

    doc.add_heading("Education", level=1)
    doc.add_paragraph("B.Tech in Computer Science and Engineering, National Institute of Technology, 2023")

    doc.add_heading("Certifications", level=1)
    doc.add_paragraph("AWS Certified Cloud Practitioner")

    docx_path = os.path.join(DATA_DIR, "resume_table_based.docx")
    doc.save(docx_path)
    print("Created:", docx_path)

# Format 4: Scanned Image-Only PDF (Testing robustness to non-extractable / OCR-required files)
def create_scanned_image_pdf():
    doc = fitz.open()
    page = doc.new_page()
    # Create an image containing blank or rendered pixels (no text stream)
    pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 500, 700), 0)
    pix.clear_with(255) # white background
    img_bytes = pix.tobytes("png")
    page.insert_image(page.rect, stream=img_bytes)
    pdf_path = os.path.join(DATA_DIR, "resume_scanned_image.pdf")
    doc.save(pdf_path)
    doc.close()
    print("Created:", pdf_path)

if __name__ == "__main__":
    create_single_col_pdf()
    create_two_col_pdf()
    create_table_docx()
    create_scanned_image_pdf()
    print("All test files successfully generated.")
