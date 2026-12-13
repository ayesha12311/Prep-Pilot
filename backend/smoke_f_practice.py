import json, urllib.request, urllib.error

BASE = "http://127.0.0.1:8000/api/v1"
SID = 1

def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()
    except Exception as e:
        return 0, repr(e)

print("=== 1. START ===")
status, qs = call("POST", "/aptitude/practice/start",
                  {"session_id": SID, "category": "verbal", "count": 5})
print("status:", status)
print(json.dumps(qs, indent=2)[:1500] if not isinstance(qs, str) else qs[:1500])

if status == 200 and isinstance(qs, list):
    print("\n=== 2. ANSWERS ===")
    for q in qs:
        s, r = call("POST", "/aptitude/practice/answer", {
            "session_id": SID, "question_id": q["id"],
            "selected_answer": q["options"][0], "mode": "practice"})
        print(q["id"], "->", s, r if s != 200 else {"is_correct": r["is_correct"]})

print("\n=== 3. ANALYSIS ===")
print(call("GET", f"/aptitude/practice/analysis/{SID}"))

print("\n=== 4. DASHBOARD aptitude_practice ===")
s, d = call("GET", f"/dashboard/{SID}")
print(s, json.dumps(d.get("aptitude_practice") if isinstance(d, dict) else d, indent=2))
