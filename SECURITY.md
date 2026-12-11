# Security

## What the plugin touches

| Resource | Used for | Where it lives |
|---|---|---|
| `orca-runtime.json` (Orca's data folder) | Reads the local endpoint and its auth token | Memory only, never written or logged |
| Orca's named pipe / unix socket | `worktree.ps`, `accounts.list` (read), `worktree.activate`, `agent.launch` | Local, no network |
| Keyboard (user32 / System Events) | Sends the shortcuts you configured to the Orca window | — |
| `libs/bridge-port.js` | Port + random **per-session** token of the 127.0.0.1 loopback channel between the plugin and its panels | Git-ignored, deleted on exit |
| Studio profile files (`ProfilesV2`) | Only the wide-screen background GIF, and only for opt-in features | Originals backed up in the `orca-deck` data folder |

No data leaves the computer. Prompts, messages, file paths and account e-mails returned by Orca are dropped before any rendering or logging.

The optional extras that download something (`scripts/make-aquarium.js`) fetch public files from orca.dev and send nothing about the user.

## Before publishing

`node scripts/validate.js` fails if any of these appear in a committable file:
- tokens (including the Orca token format);
- private keys and API keys;
- personal e-mails;
- absolute user paths (`C:\Users\...`, `/Users/...`); <!-- secret-scan: allow -->
- IP addresses;
- `orca-runtime.json` files.

`.gitignore` also blocks these, plus `dist/`, logs, runtime files and third-party artwork (`*.gif`, except the README previews in `docs/media/`).

Published presets (`node scripts/build-profiles.js --generic`) carry no device ID, user path or personal image. The **personal** preset (`--install`) is built locally into `dist/`, outside git.

## Reporting a problem

Please use GitHub's private vulnerability reporting (Security › Report a vulnerability) for anything sensitive. For other issues, open an issue, and do not attach logs with personal data.

---

**Português:** o plugin lê o token do Orca só em memória, conversa apenas com o canal local do Orca, nada sai do computador, e `node scripts/validate.js` bloqueia segredos antes de publicar. Problemas de segurança: use o relatório privado de vulnerabilidades do GitHub.
