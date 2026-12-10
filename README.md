# Terminal for NeoCloud

Open a terminal on the node through its operator-installed PTY provider. Each Fleet window has its own session, with a dark terminal canvas, responsive touch keys and confirmations for a multiline paste or replacing a running shell.

## Operator configuration

For a deployment reachable only from trusted tailnet devices, set `FLEET_ACCESS_MODE=private-tailnet` and set `FLEET_APP_ORIGIN` to the exact browser origin, including scheme and port. Terminal opens without an application access code in this mode. Session changes require that browser origin, and the operator-selected loopback PTY provider and per-window session boundary still apply.

Use a dedicated app origin if other apps on the NeoCloud node are untrusted. App requests use their own authorization independently of the NeoCloud control API. Open Terminal over HTTPS or loopback. Enter the case-sensitive application access code in each window. The code stays in the open document’s memory, so a reload asks for it again. Lock closes the current session and clears the code.

Configure three app secrets on the target node before loading the app revision.

| Secret | Value |
| --- | --- |
| ADMIN_TOKEN_SHA256 | SHA-256 digest of the ASCII access code, which is 64 random hexadecimal characters |
| PROVIDER_URL | Loopback address in the form http://127.0.0.1:PORT |
| PROVIDER_TOKEN | The operator-configured provider credential, 64 hexadecimal characters |

For example, with the access code already loaded into a trusted operator shell:

```sh
printf '%s' "$APP_ACCESS_CODE" | openssl dgst -sha256 -r | cut -d ' ' -f1 \
  | neocloud secret set terminal ADMIN_TOKEN_SHA256 --url "$NEOCLOUD_URL"
```

The operator owns the provider and chooses its fixed executable, starting directory and host account. Use the qualified loopback PTY contract and provision the provider separately. The app archive contains the browser assets and authenticated relay. The relay sends only its fixed session routes, and requests carry an authenticated principal and a per-window identity. No agent operations are registered. Without access configuration or a provider, the window shows the reason and offers Try Again.

The provider sets the session count, inactivity lease and output retention. Use a ring no larger than 128 KiB and support 2 KiB input chunks for this app relay. Fleet keeps up to 5,000 lines of scrollback in the open window. Input typed during a connection loss waits for reconnect, subject to a 1 MiB queue. If a write response is lost, the window reports that delivery is uncertain. Closing or reloading the window asks the provider to end its session. The provider lease handles cases where the close request cannot reach it.

## Verification and packaging

```sh
python3 -I scripts/check_links.py requirements
python3 -m unittest discover -s tests
npm ci --ignore-scripts
npm run build
node --check app/public/app.js
node --check app/public/connection.js
git diff --exit-code -- app/public/uikit.js app/public/uikit-notices.txt app/public/xterm.css
python3 scripts/package_release.py v0.1.0-preview.1 dist
python3 scripts/package_sealed.py v0.1.0-preview.1 dist --neoc /path/to/neoc
```

The sealed Linux archive uses the published neoc CLI for runtime 0.4.0-alpha.2. Install it first on a scratch node with the manifest’s grants and the disposable operator PTY fixture.

[Requirements](requirements/index.md) · [Approved design and Fleet scope](requirements/designs/003-neocloud-migration.md)
