# Security Policy

## Supported Versions

| Version                  | Supported |
| ------------------------ | --------- |
| Latest release (1.21.1)  | Yes       |
| Latest release (1.20.1)  | Yes       |
| Older releases           | No        |

## What counts as a security issue

KubeJS Lab runs a web server and lets people write scripts that the game executes, so a few things matter a lot
more than in an ordinary mod. Anything like the following is a security issue:

- Opening or using the editor without the permission for it, or with a leaked, guessed or reused link token
- Reading or writing files outside `kubejs/` (and the editor's own history and trash directories)
- Reaching the editor's web server from another machine when it should only listen on `127.0.0.1`
- A web page in the same browser being able to talk to the editor's API (CSRF, missing origin checks)
- Crashing or hanging a server with a manipulated packet or request
- Getting around the permission nodes, for example writing server scripts with only `files.write.client`

The direct web port on a dedicated server is plain HTTP by design (see the README). That a token can be read
off an unencrypted connection, when the port was opened to a network without HTTPS in front, is not a
vulnerability of the mod; ways around the token, the host check or the timeouts are.

Ordinary bugs, crashes you can trigger in your own singleplayer world, and compatibility problems are **not**
security issues — please report those in the [issue tracker](https://github.com/Flix100000/KubeJS-Lab/issues)
as usual.

## Reporting

**Please don't open a public issue for these.** A working exploit description is usable on every server running
the mod until the fix has reached them, which takes a lot longer than the fix itself.

Report it privately instead, through
[Report a vulnerability](https://github.com/Flix100000/KubeJS-Lab/security/advisories/new) on GitHub.

Helpful to include: the mod, KubeJS and Minecraft version, how the editor was opened (singleplayer, dedicated
server, direct web port), what an attacker can achieve, and how to reproduce it.

KubeJS Lab is a one-person side project, so there's no guaranteed response time — but security
reports get looked at first. Once a fix is released, feel free to write about the issue publicly.
