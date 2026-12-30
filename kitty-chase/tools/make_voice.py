"""Record Kitty Chase's guide: every h_* and v_* line in words.js -> audio/<lang>/<key>.mp3 (Microsoft Edge neural TTS).
Reuses Balloon Panic's recorder (same voices, trimming and loudness).

Usage:  python3 tools/make_voice.py [ar|en]
Needs:  pip install edge-tts miniaudio lameenc   and node (to read words.js)
"""
import asyncio, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'balloon-panic', 'tools'))
import make_voice as mv  # noqa: E402  (this file is __main__, so the name is free)

READ = """const w={};w.window=w;require('vm').runInNewContext(require('fs').readFileSync(process.argv[1],'utf8'),w);
const pick=l=>Object.fromEntries(Object.entries(w.KC.WORDS[l]).filter(([k])=>/^[hv]_/.test(k)));
console.log(JSON.stringify({ar:pick('ar'),en:pick('en')}))"""


async def record(lang, lines):
    out = os.path.join(HERE, '..', 'audio', lang)
    os.makedirs(out, exist_ok=True)
    sem = asyncio.Semaphore(6)
    got = await asyncio.gather(*(mv.synth(t, 'calm' if '_fork_' in k else 'hype', lang, sem) for k, t in lines.items()))
    ok = 0
    for key, (_, _, raw) in zip(lines, got):
        if raw:
            ok += 1
            with open(os.path.join(out, key + '.mp3'), 'wb') as f:
                f.write(mv.trim_and_encode(raw))
    print(f'{lang}: {ok}/{len(lines)} clips')
    return ok == len(lines)


words = json.loads(subprocess.check_output(['node', '-e', READ, os.path.join(HERE, '..', 'words.js')]))
sys.exit(0 if all([asyncio.run(record(lang, words[lang])) for lang in sys.argv[1:] or words]) else 1)
