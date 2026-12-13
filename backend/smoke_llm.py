from app.services.llm_service import generate_json, is_configured, _provider, _model

print("provider:", _provider(), "| model:", _model(), "| configured:", is_configured())

result = generate_json(
    'Return JSON exactly like {"status": "ok", "greeting": "<one short friendly sentence>"}'
)
print("LLM replied:", result)