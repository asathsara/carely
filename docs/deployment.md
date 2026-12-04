# Docker deployment (SCRUM-173)

The Alpine app image, database migrations, and service startup have been verified on Docker Desktop with a fresh demo database. Use the checklist below when verifying another installation.

## Configuration

Use Docker Desktop with Linux containers on Windows, or Docker Engine with Compose v2 on a server. Run commands from the repository root. The examples below use PowerShell.

```powershell
Copy-Item .env.docker.example .env.docker
node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"
```

Edit `.env.docker` before continuing. Replace the PostgreSQL password and Better Auth secret with separate generated values, and choose a strong administrator password. Use URL-safe PostgreSQL user/database names and a hexadecimal password because Compose constructs the connection URL from them. The application container uses the Compose PostgreSQL service, not the Supabase URL in your developer `.env.local`.

Set `BETTER_AUTH_URL` to the URL used in the browser, including a non-default port. It also supplies the public auth-client URL at build time; rebuild when it changes. The other credentials and settings are supplied at runtime. Secrets and local backups are excluded from Git and the Docker build context. Build stages use disposable placeholder credentials, not deployment credentials.

By default, the app listens on localhost:3000, PostgreSQL on localhost:5432, and Mailpit's captured mail is at localhost:8025. Override the ports if they are occupied. For a server, configure `APP_BIND_ADDRESS` and put HTTPS in front of the app. Mailpit captures demo messages; configure your SMTP environment values for real delivery.

## Install and start

Start the app, bootstrap the admin, and check service status.

```powershell
docker compose --env-file .env.docker up -d --build app
docker compose --env-file .env.docker --profile tools run --rm seed-admin
docker compose --env-file .env.docker ps -a
```

The startup sequence waits for PostgreSQL's health check, runs the migration service to successful completion, then starts Next.js. The app image uses Next's standalone output as a non-root user and includes public/static assets and the email templates read at runtime. Database tools run in the separate `tooling` build target, not in the serving container.

The administrator command is explicit and can be repeated without replacing existing accounts. A fresh database starts with the five specialties from the historical migration and an empty medicine catalogue, stock and visit reasons. Existing database volumes retain their original credentials; changing the env file does not reset the database role password.

The usual `up` command includes the migration dependency. To explicitly rerun pending migrations:

```powershell
docker compose --env-file .env.docker run --rm migrate
```

Rebuild the application after code or build-time configuration changes.

```powershell
docker compose --env-file .env.docker up -d --build app
```

Stop services while retaining the database volume:

```powershell
docker compose --env-file .env.docker down
```

## Local demo and live queue

Use a separate `.env.docker.demo` copied from `.env.docker.example`. Set `COMPOSE_PROJECT_NAME=carely-demo`, `POSTGRES_DB=carely_demo`, `APP_PORT=3001`, `BETTER_AUTH_URL=http://localhost:3001`, `POSTGRES_PORT=5433`, `SMTP_TEST_PORT=1026`, and `MAILPIT_PORT=8026`. Keep the Mailpit SMTP settings and `ADMIN_EMAIL=admin@carely.local`. Generate separate values for `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `ADMIN_PASSWORD`, and `DEMO_PASSWORD`. The fictional staff and patients share `DEMO_PASSWORD`.

```powershell
docker compose -p carely-demo --env-file .env.docker.demo up -d --build --wait app
docker compose -p carely-demo --env-file .env.docker.demo run --rm --build seed-demo
```

The seed signs in as admin to invite staff, verifies patient signups through Mailpit, and gives today's clinic a mix of booked, checked-in, and completed visits. Log in as `reception@example.test` and select **Dr Maya Perera** under **Queue Management**. Use `patient3@example.test`, `patient4@example.test`, or `patient5@example.test` to view their own live queue in a separate browser session. `patient6@example.test` has a booking with **Dr Ravi Silva** awaiting check-in. `patient1@example.test` and `patient2@example.test` have completed visits with synthetic prescriptions. The demo uses the clinic date in `Asia/Colombo`. Run `seed-demo` again on a new clinic date to populate that day's queue.

## Fresh-install checklist

Use a distinct `COMPOSE_PROJECT_NAME` such as `carely-fresh-check` and unoccupied host ports in a separate ignored env file. This creates a new named volume without touching an existing deployment. Repeat the install commands with that env file, then record:

- Image build succeeds; the migration container exits 0; PostgreSQL and the app become healthy.
- `/login` returns 200; the seeded administrator can sign in; a protected page rejects an anonymous caller.
- The five specialties exist, and catalogue/stock/reason tables are empty on a fresh install.
- An invitation/reset message appears in Mailpit when the relevant flow is exercised.
- Restarting the services preserves the administrator account and database records.

Keep the command outputs, date and a screenshot with synthetic account details. Record the [six-role walkthrough](workflows.md#manual-release-walkthrough) separately from the fresh-install check. Diagnostics: `docker compose --env-file .env.docker logs --tail 100 app migrate postgres`. Do not publish logs containing credentials or patient values.

See [backup and restore](backup-restore.md) for SCRUM-196.

Reference: startup conditions follow the [Docker Compose startup-order documentation](https://docs.docker.com/compose/how-tos/startup-order/). Standalone packaging follows the installed Next.js guide at `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md`.

## Local checks and deployment status

The Next.js production build generates standalone output for the Node 24 Alpine runtime. Next.js 16.4.6 addresses the security advisories affecting the previously pinned version, 16.4.0.
