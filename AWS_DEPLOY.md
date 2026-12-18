# Deploying MovieBook on AWS Management Console

This folder (`moviebook-aws`) is a clean, production-ready package with `node_modules`, `.aistudio`, and local `data/` excluded, plus pre-built `dist/` and `dist-server/` bundles.

> **Important Runtime Requirement:** This app uses Node.js built-in `node:sqlite`, which requires **Node.js 22.13+** (already configured in `package.json` `engines`, `Dockerfile`, and `apprunner.yaml`).

---

## Option 1: AWS Elastic Beanstalk (Upload ZIP in Console)

1. Zip the **contents** of `moviebook-aws/` (or use the generated `moviebook-aws.zip` directly — do not nest an extra outer folder).
2. Open **AWS Management Console → Elastic Beanstalk → Create application**.
3. Choose **Platform**:
   - **Node.js 22** (recommended if available in your region), OR
   - **Docker** (uses the included `Dockerfile` with `node:22-alpine` automatically — works in every region).
4. Under **Application code**, choose **Upload your code** and upload `moviebook-aws.zip`.
5. Under **Configure more options → Software → Environment properties**, set:
   - `NODE_ENV` = `production`
   - `AUTH_SESSION_SECRET` = `<long random secret>`
   - `ADMIN_EMAIL` = `admin@moviebook.cinema` (or your admin email)
   - `ADMIN_PASSWORD` = `<strong password>` (or leave unset to claim via the Admin Setup UI on first visit)
   - Optional: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `TMDB_API_KEY`
6. Health check path is pre-configured to `/api/health` in `.ebextensions/01_env.config`.

---

## Option 2: AWS App Runner

1. Push the contents of `moviebook-aws/` to a GitHub repository (or build the `Dockerfile` and push to Amazon ECR).
2. Open **AWS Management Console → AWS App Runner → Create service**.
3. Choose **Source code repository** (uses `apprunner.yaml` with `nodejs22`) or **Container registry** (ECR image from `Dockerfile`).
4. Set environment variables (`AUTH_SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, etc.) and set the health check path to `/api/health`.

---

## Option 3: AWS EC2 (Ubuntu / Amazon Linux 2023)

1. Install **Node.js 22+**:
   ```bash
   curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
   sudo yum install -y nodejs
   ```
2. Copy `moviebook-aws/` to the server (e.g. `/var/www/moviebook`), create `.env` from `.env.example`, and run:
   ```bash
   npm ci
   npm run build
   NODE_ENV=production PORT=3000 npm start
   ```
   (Use `pm2` or `systemd` + Nginx reverse proxy for production.)
