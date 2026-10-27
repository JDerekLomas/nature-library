#!/bin/sh
# Production deploy. thenaturelibrary.org is attached to the nature-library project in the
# dereklomas-projects Vercel team, so the site goes there; Qasim's own project stays a mirror.
set -e
cd "$(dirname "$0")/.."
VERCEL_ORG_ID=team_lpvBLTNADOdDvzq054wPGov8 VERCEL_PROJECT_ID=prj_m8JST0hNqCaSztOuciTkxqTxsQVQ vercel deploy --prod --yes --archive=tgz
vercel deploy --prod --yes --archive=tgz >/dev/null
