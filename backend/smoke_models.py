import logging, time
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)

from app.services.llm_service import get_model_chain, generate_json

print("\nModels this call will try, in order:")
for i, m in enumerate(get_model_chain(), 1):
    print(f"  {i}. {m}")

for run in (1, 2):
    t = time.time()
    r = generate_json('Reply with JSON: {"status": "ok"}')
    print(f"\nRun {run}: {r}  ({time.time() - t:.1f}s)")
    print("Next call would try:", get_model_chain()[:3])
