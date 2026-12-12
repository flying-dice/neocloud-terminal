# Terminal for NeoCloud

Open a terminal on the node through its operator-installed PTY provider. Each Fleet window has its own session, with a dark terminal canvas, responsive touch keys and confirmations for a multiline paste or replacing a running shell.

## Operator configuration

Terminal opens directly. Once an operator installs and configures a loopback PTY provider, callers who can reach the app can use its HTTP routes. Configure the provider where callers are trusted to use the host account. Use a dedicated app origin if other apps on the NeoCloud node are untrusted. Terminal registers no agent tools or MCP operations.

| Secret | Value |
| --- | --- |
| PROVIDER_URL | Loopback address in the form http://127.0.0.1:PORT |
| PROVIDER_TOKEN | The operator-configured provider credential, 64 hexadecimal characters |

The operator chooses the fixed executable, starting directory and host account. The relay sends only its fixed session routes. It uses the provider credential server-side and binds each session to its browser window. Without a reachable provider the window shows the reason and offers Try Again.

The provider sets the session count, inactivity lease and output retention. Use a ring no larger than 128 KiB and support 2 KiB input chunks for this app relay. Fleet keeps up to 5,000 lines of scrollback in the open window. Input typed during a connection loss waits for reconnect, subject to a 1 MiB queue. If a write response is lost, the window reports that delivery is uncertain. Closing or reloading the window asks the provider to end its session. The provider lease handles cases where the close request cannot reach it.

## Verification and packaging

The window is a Svelte and Vite app on the shared Fleet UI Kit (`uikit-lit`). `npm run build` builds the pinned Kit, then writes the public assets to `app/public`, which is not committed. The release and browser jobs build them before packaging.

```sh
python3 -I scripts/check_links.py requirements
python3 -m unittest discover -s tests
npm ci --ignore-scripts
npm run build
python3 scripts/package_release.py v0.1.0-preview.1 dist
python3 scripts/package_sealed.py v0.1.0-preview.1 dist --neoc /path/to/neoc
```

The sealed Linux archive uses the published neoc CLI for runtime 0.4.0-alpha.2. Install it first on a scratch node with the manifest’s grants and the disposable operator PTY fixture.

[Requirements](requirements/index.md) · [Approved design and Fleet scope](requirements/designs/003-neocloud-migration.md)
