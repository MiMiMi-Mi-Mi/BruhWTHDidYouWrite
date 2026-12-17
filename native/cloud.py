"""One-shot cloud adapters. Never give the browser a stored key or raw service error."""
import http.client
import json
import re
import subprocess

# Each endpoint is fixed. Never follow redirects, send a key in a URL or accept a custom host.
PROVIDERS = {
    "openai": ("api.openai.com", "/v1/models", "/v1/chat/completions"),
    "deepseek": ("api.deepseek.com", "/models", "/chat/completions"),
    "claude": ("api.anthropic.com", "/v1/models", "/v1/messages"),
    "gemini": ("generativelanguage.googleapis.com", "/v1beta/models?pageSize=100",
               "/v1beta/models/{}:generateContent"),
}
ERRORS = {
    401: "API key rejected. Disconnect and reconnect with a valid key.",
    402: "Insufficient credits. Check provider billing.",
    403: "Access denied. Check the key, model permissions and region.",
    404: "Model unavailable. Reconnect to refresh the model list.",
    429: "Rate limit or quota reached. Check your plan and try again later.",
}
VAULT_ERROR = "Keyring unavailable. Install secret-tool (libsecret) and unlock your desktop keyring."


class CloudError(Exception):
    """Only fixed, user-safe messages belong here."""


def keyring(action, provider, profile, secret=None):
    if not re.fullmatch(r"[a-f0-9]{32}", profile) or provider not in PROVIDERS:
        raise ValueError
    args = ["/usr/bin/secret-tool", action]
    if action == "store":
        args += ["--label=BruhWTHDidYouWrite · " + provider]
    args += ["application", "bruhwthdidyouwrite", "provider", provider, "profile", profile]
    try:
        proc = subprocess.run(args, input=secret.encode() if secret else b"",
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=25)
    except (OSError, subprocess.SubprocessError):
        raise CloudError(VAULT_ERROR) from None
    if proc.returncode:
        raise CloudError(VAULT_ERROR + (" Key missing or locked. Reconnect if needed." if action == "lookup" else ""))
    if action == "lookup":
        return valid_key(proc.stdout.decode().strip())


def valid_key(key):
    if not isinstance(key, str) or not re.fullmatch(r"[!-~]{8,1024}", key):
        raise CloudError("Enter a valid API key without spaces.")
    return key


def exchange(provider, key, model=None, body=None):
    host, listing, endpoint = PROVIDERS[provider]
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if provider == "claude":
        headers.update({"x-api-key": key, "anthropic-version": "2023-06-01"})
    elif provider == "gemini":
        headers["x-goog-api-key"] = key
    else:
        headers["Authorization"] = "Bearer " + key
    conn = http.client.HTTPSConnection(host, timeout=45 if body else 12)
    try:
        conn.request("POST" if body else "GET", endpoint.format(model) if body else listing,
                     json.dumps(body).encode() if body else None, headers)
        response = conn.getresponse()
        if response.status != 200:
            if response.status == 400 and not body:
                raise CloudError("API key rejected. Check your key and provider.")
            raise CloudError(ERRORS.get(response.status, "Provider rejected the request or is unavailable."))
        raw = response.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024 or key.encode() in raw:
            raise CloudError("Unexpected provider response.")
        return json.loads(raw)
    except (OSError, http.client.HTTPException):
        raise CloudError("Could not reach the provider securely. Check your connection.") from None
    finally:
        conn.close()


def supported(provider, model):
    if not isinstance(model, str) or not re.fullmatch(r"[a-zA-Z0-9._-]{2,100}", model):
        return False
    prefixes = {"claude": "claude-", "gemini": "gemini-", "openai": "gpt-", "deepseek": "deepseek-"}
    return model.startswith(prefixes[provider]) and not re.search(
        r"image|audio|tts|realtime|search|transcribe|embed|computer-use|robotics|live-|codex|instruct|moderation|deep-research|reasoner|customtools|chat-latest|gpt-\d+(?:\.\d+)?-pro", model)


def models(provider, key):
    result = exchange(provider, key)
    if provider == "gemini":
        names = [m["name"].removeprefix("models/") for m in result["models"]
                 if "generateContent" in m.get("supportedGenerationMethods", [])]
    else:
        names = [m["id"] for m in result["data"]]
    preferred = {"openai": "mini", "gemini": "flash", "claude": "haiku", "deepseek": "flash"}[provider]
    def rank(name):
        return ("preview" in name or "exp" in name, preferred not in name,
                bool(re.search(r"-\d{4}-?\d{2}-?\d{2}$", name)), len(name))
    ids = sorted(dict.fromkeys(m for m in names if supported(provider, m)), key=rank)
    if not ids:
        raise CloudError("No compatible text models found. Check API permissions.")
    return ids[:80]


def complete(provider, key, model, system, selection):
    if not supported(provider, model):
        raise ValueError
    if provider == "gemini":
        body = {"systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": selection}]}],
                "generationConfig": {"responseMimeType": "application/json", "maxOutputTokens": 8192}}
    elif provider == "claude":
        body = {"model": model, "max_tokens": 8192, "system": system,
                "messages": [{"role": "user", "content": selection}]}
    else:
        body = {"model": model, "messages": [{"role": "system", "content": system},
                {"role": "user", "content": selection}], "response_format": {"type": "json_object"}}
        if provider == "openai":
            body.update(store=False, max_completion_tokens=8192)
        else:
            body.update(max_tokens=8192, thinking={"type": "disabled"})
    result = exchange(provider, key, model, body)
    if provider == "gemini":
        answer = "".join(p.get("text", "") for p in result["candidates"][0]["content"]["parts"]
                         if not p.get("thought"))
    elif provider == "claude":
        answer = "".join(p["text"] for p in result["content"] if p["type"] == "text")
    else:
        answer = result["choices"][0]["message"]["content"]
    if not isinstance(answer, str) or key in answer:
        raise ValueError
    answer = answer.strip()
    if answer.startswith('```') and answer.endswith('```'):
        answer = answer.partition("\n")[2][:-3].strip()
    return answer.encode()


def handle(data, validate, messages, parse):
    try:
        provider, profile = data["provider"], data["profile"]
        if provider not in PROVIDERS or not re.fullmatch(r"[a-f0-9]{32}", profile):
            raise ValueError
        action = data["action"]
        if action == "connect":
            key = valid_key(data.pop("key"))
            available = models(provider, key)
            keyring("store", provider, profile, key)
            return {"ok": True, "models": available}
        if action == "disconnect":
            keyring("clear", provider, profile)
            return {"ok": True}
        if action != "check":
            raise ValueError
        request = data["request"]
        validate(request)
        if request["mode"] != "rewrite" or request["style"] not in ("Natural", "Casual", "Professional", "Formal", "Concise"):
            raise ValueError
        # Construct a fresh payload. Never forward a dictionary, custom instructions or page metadata.
        system, _ = messages(dict(request, instructions="", protected=[]))
        selection = {"selection": request["text"]}
        if request["mode"] == "rewrite":
            selection["style"] = request["style"]
        key = keyring("lookup", provider, profile)
        raw = complete(provider, key, data["model"], system, json.dumps(selection, ensure_ascii=False))
        return parse(raw, request)
    except CloudError as error:
        return {"error": str(error)}
    except (ValueError, KeyError, TypeError, IndexError, AttributeError, RecursionError, OverflowError):
        return {"error": "Could not verify the provider response. Check the model and try again."}
