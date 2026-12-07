#!/usr/bin/env python3
"""Run one scheduled job by name: left to the last run when that is still going, recorded in job_run, its exit status kept.

usage: python3 scripts/run_job.py floor

The jobs are in sbm_data/jobs.py and their times in the crontab file. Reads SBM_DATABASE_URL."""
import argparse, os, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sbm_data import jobs

ap = argparse.ArgumentParser()
ap.add_argument("job", help="a job named in sbm_data/jobs.py")
a = ap.parse_args()
sys.exit(jobs.run(os.environ["SBM_DATABASE_URL"], a.job, ROOT))
