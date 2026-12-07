# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Carely, please report it responsibly rather than opening a public issue:

1. **Do not** disclose the vulnerability publicly before it has been reviewed and patched.
2. Contact the project maintainers privately with:
   - A description of the issue and affected files/routes.
   - Steps to reproduce or a minimal proof of concept.
   - Potential impact (e.g., authentication bypass, data exposure, privilege escalation).

## Self-Hosted Deployment Responsibilities

Carely is open-source software designed for self-hosting. Each deploying hospital or clinic acts as the data controller for its own instance and is responsible for:

- **Secrets & Authentication:** Setting a strong, unique `BETTER_AUTH_SECRET` and `ADMIN_PASSWORD`, and serving the application over HTTPS in production.
- **Database & Backups:** Securing PostgreSQL access, encrypting backups, and applying schema migrations promptly.
- **Legal & Healthcare Compliance:** Publishing and maintaining the hospital's own **Privacy Policy** and **Terms of Use** (configurable under **Admin → System Settings**) in accordance with applicable healthcare and data-protection regulations.
