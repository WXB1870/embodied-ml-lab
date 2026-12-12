"""Check printed results of the short, standard-library examples served in theory pages."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
lessons = json.loads((root / 'dist/data/lessons.json').read_text())
count = 0
for lesson in lessons:
    for section in lesson['sections'] + lesson.get('advancedSections', []):
        trial = section.get('tryIt')
        if not trial:
            continue
        name = f"{lesson['id']}/{section['id']}"
        with tempfile.TemporaryDirectory() as work:
            result = subprocess.run(
                [sys.executable, '-I', '-S', '-X', 'utf8', '-c', section['code']],
                cwd=work, capture_output=True, encoding='utf-8', timeout=8,
            )
        if result.returncode or result.stdout.strip() != trial['output']:
            sys.exit(f"{name} expected {trial['output']!r}, got {result.stdout!r}\n{result.stderr}")
        count += 1
print(f"{count} inline Python examples matched their published outputs.")
