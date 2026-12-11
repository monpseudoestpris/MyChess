#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${1:-flashback-education}"

if ! command -v gcloud >/dev/null 2>&1; then
  echo "Erreur : 'gcloud' n'est pas installé." >&2
  exit 1
fi

echo "==> Vérification de la session gcloud..."
if ! gcloud auth list --filter=status:ACTIVE --format="value(account)" | grep -q .; then
  gcloud auth login
fi

echo "==> Sélection du projet GCP : ${PROJECT_ID}"
gcloud config set project "${PROJECT_ID}"

echo "==> Configuration du quota project ADC..."
gcloud auth application-default set-quota-project "${PROJECT_ID}"

echo "==> Activation de Vertex AI et Cloud Text-to-Speech..."
gcloud services enable \
  aiplatform.googleapis.com \
  texttospeech.googleapis.com \
  --project="${PROJECT_ID}"

echo "OK : projet '${PROJECT_ID}' prêt pour Vertex AI et Google Cloud Text-to-Speech."
