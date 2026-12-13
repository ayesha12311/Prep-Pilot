from app.schemas.aptitude_questions import section_key_for
for c in ["Technical", "Quantitative", "Quantitative Aptitude", "Logical Reasoning", "Verbal Ability", "Operating Systems", "Operating System"]:
    print(repr(c), "->", section_key_for(c))
