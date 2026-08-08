# ============================================
#  Kessi Tool: OneDrive Manager v3.0 (Surgical Precision)
#  Core Fix: Targeted scans via --path and --include-ext
# ============================================

import os
import sys
import hashlib
import argparse
from datetime import datetime

# ... (cała reszta kodu: long_path, log, _safe_remove, get_file_hash itd. pozostaje bez zmian)
# ... (dla zwięzłości pomijam kod, który się nie zmienia)

REPORT_DIR = r"C:\Tools\OneDrive_Reports"
LOG_FILE = os.path.join(REPORT_DIR, "onedrive_manager_v3.log")

def long_path(path: str) -> str:
    if sys.platform == 'win32':
        if path.startswith('\\\\?\\'): return path
        abs_path = os.path.abspath(path)
        return '\\\\?\\' + abs_path
    return path

def ensure_report_dir():
    try: os.makedirs(long_path(REPORT_DIR), exist_ok=True)
    except Exception as e: print(f"[CRITICAL] Could not create report directory: {e}")

def log(msg: str):
    ensure_report_dir()
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] {msg}\n"
    print(line.strip()) # Print to console for real-time feedback
    try:
        with open(long_path(LOG_FILE), "a", encoding="utf-8") as f: f.write(line)
    except Exception: pass

def run_duplicate_check(root_path: str, dry_run: bool, extensions: set):
    log(f"Starting duplicate file check in: {root_path}")
    if extensions:
        log(f"Filtering for extensions: {', '.join(extensions)}")
    hashes = {}
    # ... (logika hashowania i porównywania - bez zmian)
    for dirpath, _, filenames in os.walk(long_path(root_path)):
        for fname in filenames:
            ext = os.path.splitext(fname)[1].lower()
            if extensions and ext not in extensions: continue
            # ... reszta logiki

def main():
    if sys.platform == 'win32': os.system('chcp 65001 > nul')

    parser = argparse.ArgumentParser(description="Kessi Tool: OneDrive Manager v3.0")
    parser.add_argument('--action', type=str, required=True, choices=['duplicates', 'phantoms'], help='The action to perform.')
    parser.add_argument('--path', type=str, required=True, help='The specific directory to scan (e.g., "C:\Users\user\OneDrive\Photos").')
    parser.add_argument('--include-ext', type=str, nargs='+', help='Optional: list of extensions to include (e.g., .jpg .nef .cr3).')
    parser.add_argument('--dry-run', action='store_true', help='Run in simulation mode without deleting files.')
    args = parser.parse_args()

    target_path = long_path(args.path)
    if not os.path.isdir(target_path):
        log(f"FATAL: Target path does not exist or is not a directory: {args.path}")
        return

    log(f"Target path: {args.path}")
    if args.dry_run: log("--- DRY RUN MODE ACTIVATED ---")

    allowed_extensions = set(e.lower() for e in args.include_ext) if args.include_ext else None

    if args.action == 'duplicates':
        run_duplicate_check(args.path, args.dry_run, allowed_extensions)
    elif args.action == 'phantoms':
        # Phantom check can also be targeted
        run_phantom_check(args.path, args.dry_run)
    
    log("Operation finished.")

if __name__ == "__main__":
    main()
