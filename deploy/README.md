# Going live, and staying live

Every change that reaches `main` goes live by itself, once its checks are green:

1. You (or Claude) make a change on a branch and open a pull request. GitHub runs all tests.
2. You merge it. GitHub tests `main` again and builds one package with the shop and the backend.
3. The server looks every minute, sees the new package and downloads it. Nobody logs in to the server, and
   GitHub has no key to it.
4. The server tries the new version on a **copy** of the database, without internet. If that fails, nothing changes.
5. It stops the old backend, saves a backup, and starts the new one. Visitors wait a few seconds; they see no error.
6. The new shop pages start in the idle copy (blue or green). Visitors go there once it answers.

If a step fails, the old version stays or comes back, and GitHub shows a red cross and emails you. If the new version had
already changed the database, its backend stays and only the shop pages are the old ones: fix it with a new version.

**One rule for changes to the database:** only add things. Never rename or remove something the version before
still uses; do that one release later. Otherwise going back isn't possible.

## Set it up once

**On AWS**

- Ubuntu 24.04 and 20 GB of disk. 1 GB of memory is enough (a release under load needed about 510 MB besides
  Ubuntu's own services), with 2 GB of swap as a reserve. Give the server an **Elastic IP**, or its address changes when it
  restarts.
- Security group: ports 80 and 443 open to everyone. Port 22 only to your own address.
- Turn on daily snapshots of the disk (EC2 → Lifecycle Manager). The server also saves a copy of the database each
  night, but on the same disk.

**In Cloudflare**

- DNS: `veraah.in`, `www.veraah.in` and `api.veraah.in`, all three with the server's address and the proxy on (orange
  cloud). Leave the email records as they are. This replaces the "Coming Soon" page.
- SSL/TLS: **Full**, and once the shop is online **Full (strict)**. Never Flexible: the page would then send visitors
  in circles.
- Security → Settings: turn **Bot Fight Mode** off. It can stop GitHub from checking a release and shoppers from
  reaching `api.veraah.in`, and the free plan allows no exceptions.
- Security → Settings: turn **Email Address Obfuscation** off. It rewrites the pages, which can break the parts that
  React runs.

**On the server**

```sh
git clone https://github.com/Ashmit-Aryan/Veraah.git
sudo ./Veraah/deploy/setup.sh
sudo nano /etc/veraah/backend.env      # ADMIN_EMAIL, ADMIN_PASSWORD, SMTP_URL. Keep PAYMENTS=off for now
sudo ./Veraah/deploy/setup.sh          # again: now it starts
```

**On GitHub**, Settings → Secrets and variables → Actions → **Variables**. They are public, not secrets:

| Name                    | Value                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`       | `https://veraah.in`                                                    |
| `PUBLIC_API_URL`        | `https://api.veraah.in`. Without it nothing is released                |
| `PUBLIC_ALLOW_INDEXING` | `false`. Set it to `true` on the day you open                          |
| `SERVER_RUNNER`         | Only for an ARM server (`uname -m` says `aarch64`): `ubuntu-24.04-arm` |

Then Actions → CI → the newest run on `main` → Re-run all jobs. The first time, GitHub may keep the package private:
open it on your GitHub profile under Packages, then Package settings → Change visibility → Public.

**If you make the project private**, leave the package private too. Then:

- The server needs a key to download it: on GitHub, Settings → Developer settings → Tokens (classic), with only
  `read:packages`. Type it on the server yourself: `sudo docker login ghcr.io -u Ashmit-Aryan`. When it expires, new
  versions stop arriving, and the shop keeps running.
- Protecting `main` needs GitHub Pro on the account that owns the project. Pro on another account doesn't count.
- The CodeQL security check stops: for personal accounts it is for public projects only. Remove `codeql.yml`.
- `git clone` on the server asks for a key as well.

## Commands on the server

| Command                             | Does                                                                |
| ----------------------------------- | ------------------------------------------------------------------- |
| `sudo veraah-deploy status`         | What is live                                                        |
| `sudo veraah-deploy rollback`       | Goes back to the version before, and stays there until the next one |
| `sudo veraah-deploy backup`         | Saves a copy of the database now                                    |
| `journalctl -u veraah-deploy -n 50` | What the last releases said                                         |
| `sudo docker logs veraah-backend`   | What the backend says                                               |

After a change in `/etc/veraah/backend.env`: `sudo docker restart veraah-backend`.

After a change in this folder: `git pull` in `Veraah` on the server, then run `setup.sh` again. The scripts run with
full rights on the server, so they never update themselves.

Copies of the database are in `/var/lib/veraah/data/backups` for 14 days. They hold customers' details. To put one back:

```sh
sudo systemctl stop veraah-deploy.timer && sudo docker stop veraah-backend
cd /var/lib/veraah/data && sudo rm -f veraah.db-wal veraah.db-shm
sudo cp -p backups/THE-ONE-YOU-WANT.db veraah.db      # orders made after that copy are lost
sudo docker start veraah-backend && sudo systemctl start veraah-deploy.timer
```
