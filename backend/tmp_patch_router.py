import re, sys, shutil
p = r"app\api\v1\aptitude_practice.py"
shutil.copy(p, p + ".bak")
raw = open(p, "rb").read().decode("utf-8")
crlf = "\r\n" in raw
s = raw.replace("\r\n", "\n")

EDITS = [
("from app.services.llm_service import LLMError\n",
 "from app.services.llm_question_service import QuestionModelMissing, UnknownCategory\nfrom app.services.llm_service import LLMError\n"),

("""            body.difficulty, body.role, body.jd_text,
        )
    except LLMError as exc:
""",
"""            body.difficulty, body.role, body.jd_text,
        )
    except UnknownCategory as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")
    except LLMError as exc:
"""),

("""        raise HTTPException(status_code=503, detail="Answer saved, but the explanation service is unavailable.")
""",
"""        raise HTTPException(status_code=503, detail="Answer saved, but the explanation service is unavailable.")
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")
"""),

("""    return practice_service.get_retry_questions(db, session_id, category, limit)
""",
"""    try:
        return practice_service.get_retry_questions(db, session_id, category, limit)
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")
"""),

("""            db, body.session_id, body.count_per_category, body.role, body.jd_text,
        )
    except LLMError as exc:
""",
"""            db, body.session_id, body.count_per_category, body.role, body.jd_text,
        )
    except UnknownCategory as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")
    except LLMError as exc:
"""),
]

for i, (old, new) in enumerate(EDITS, 1):
    n = s.count(old)
    if n != 1:
        print(f"ABORT: edit {i} matched {n} times, file not changed"); sys.exit(1)
    s = s.replace(old, new)

if crlf:
    s = s.replace("\n", "\r\n")
open(p, "wb").write(s.encode("utf-8"))
print("PATCHED OK (backup: aptitude_practice.py.bak)")
