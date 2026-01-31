# Deploy new version to Google Cloud Run

Your service is already on **Google Cloud Run** (project: **Simulanis Inventory**, service: **e9ogral**, region: **us-west1**).

## Prerequisites

1. **Google Cloud SDK (gcloud)**  
   Install: https://cloud.google.com/sdk/docs/install  

2. **Login and project**  
   In a terminal:

   ```bash
   gcloud auth login
   gcloud config set project SIMULANIS_INVENTORY_PROJECT_ID
   ```
   Replace `SIMULANIS_INVENTORY_PROJECT_ID` with your actual GCP project ID (the one used for "Simulanis Inventory").

3. **Enable APIs** (if not already):
   ```bash
   gcloud services enable run.googleapis.com
   gcloud services enable cloudbuild.googleapis.com
   ```

## Deploy a new revision

From the **project root** (where `Dockerfile` and `package.json` are):

```bash
gcloud run deploy e9ogral --source . --region us-west1
```

- **`--source .`** — Cloud Build builds the image from the current directory using the Dockerfile, then deploys it.
- You will be prompted for:
  - **Allow unauthenticated invocations?** — Choose `y` if the app should be public (like now).

After it finishes, the new URL (same as before) will be shown, e.g.  
`https://e9ogral-806246155002.us-west1.run.app`

## Optional: set project and region once

```bash
gcloud config set project YOUR_PROJECT_ID
gcloud config set run/region us-west1
```

Then you can deploy with:

```bash
gcloud run deploy e9ogral --source .
```

## Deploy from Cloud Console (UI)

1. Open [Cloud Run](https://console.cloud.google.com/run) → select service **e9ogral**.
2. Click **Edit & deploy new revision**.
3. Under **Container**, choose **Continuously deploy from a repository** and connect your repo, **or** use **Deploy from a container image** and point to an image you built and pushed (e.g. from Artifact Registry).

For one-off updates without CI/CD, using **Deploy from a container image** requires building and pushing the image first (e.g. with `gcloud builds submit` and then `gcloud run deploy --image ...`). The `gcloud run deploy --source .` flow above does both in one step.

## Summary

- **Dockerfile** — Builds the Vite app and serves the `dist` folder on `PORT` (8080 on Cloud Run).
- **Deploy command** — From project root:  
  `gcloud run deploy e9ogral --source . --region us-west1`
