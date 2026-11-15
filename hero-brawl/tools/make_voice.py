"""Record the game's voice with Microsoft Edge neural TTS (free, via edge-tts).

Hero Brawl's announcer: every line in words.js (HB.WORDS.SAY) gets its own clip: audio/<lang>/<id>.mp3 plus an
index.js manifest (text -> clip id) that the game loads, so it works on GitHub Pages and when opened as a file.
Arabic is ar-SA Zariyah, slow and clear for little kids; English is en-US Ana (a child voice).

Usage:  python3 tools/make_voice.py            (both languages)
        python3 tools/make_voice.py ar
Needs:  pip install edge-tts miniaudio lameenc   and node (to read words.js)
"""
import array, asyncio, hashlib, json, os, subprocess, sys

import edge_tts, lameenc, miniaudio

# The app's kids voices (the same voice as Monkey Mischief and the other games), in two moods:
#   calm = instructions, slow and clear (like the other games)
#   hype = the game's thrills (events, countdown, winner): quicker, brighter and louder, so it sounds exciting
VOICES = {
    'ar': {'calm': dict(voice='ar-SA-ZariyahNeural', rate='-16%', pitch='+10Hz'),
           'hype': dict(voice='ar-SA-ZariyahNeural', rate='-2%', pitch='+24Hz', volume='+15%')},
    'en': {'calm': dict(voice='en-US-AnaNeural', rate='-6%', pitch='+0Hz'),
           'hype': dict(voice='en-US-AnaNeural', rate='+8%', pitch='+14Hz', volume='+15%')},
}
SR = 24000
HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '..')


def trim_and_encode(mp3_bytes):
    snd = miniaudio.decode(mp3_bytes, output_format=miniaudio.SampleFormat.SIGNED16, nchannels=1, sample_rate=SR)
    s = snd.samples
    first = next((i for i in range(len(s)) if abs(s[i]) > 500), 0)
    last = next((i for i in range(len(s) - 1, -1, -1) if abs(s[i]) > 500), len(s) - 1)
    pad = int(SR * 0.03)
    seg = array.array('h', s[max(0, first - pad):min(len(s), last + pad)])
    # every clip at the same loudness (about -18 dBFS RMS), never clipping
    if len(seg):
        rms = (sum(v * v for v in seg) / len(seg)) ** 0.5 or 1
        peak = max(abs(v) for v in seg) or 1
        gain = min(4000 / rms, 31000 / peak)
        seg = array.array('h', (max(-32767, min(32767, int(v * gain))) for v in seg))
    fade = min(len(seg) // 4, int(SR * 0.012))
    for i in range(fade):
        seg[i] = int(seg[i] * i / fade)
        seg[-1 - i] = int(seg[-1 - i] * i / fade)
    enc = lameenc.Encoder()
    enc.set_bit_rate(64)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    return enc.encode(seg.tobytes()) + enc.flush()


async def synth(text, mood, lang, sem):
    settings = VOICES[lang][mood]
    async with sem:
        err = None
        for attempt in range(4):
            try:
                buf = b''
                async for chunk in edge_tts.Communicate(text, **settings).stream():
                    if chunk['type'] == 'audio':
                        buf += chunk['data']
                if buf:
                    return text, mood, buf
            except Exception as e:  # network hiccup: try again
                err = e
            await asyncio.sleep(1 + attempt * 2)
        print('FAILED', lang, text, err)
        return text, mood, None


async def record(lang, texts):
    sem = asyncio.Semaphore(6)
    results = await asyncio.gather(*(synth(t, mood, lang, sem) for t, mood in texts))
    outdir = os.path.join(GAME, 'audio', lang)
    os.makedirs(outdir, exist_ok=True)
    manifest = {}
    for text, mood, raw in results:
        if not raw:
            continue
        clip_id = hashlib.md5(f"{VOICES[lang][mood]}|{text}".encode()).hexdigest()[:12]
        with open(os.path.join(outdir, clip_id + '.mp3'), 'wb') as f:
            f.write(trim_and_encode(raw))
        manifest[text] = clip_id
    for name in os.listdir(outdir):  # drop clips no longer used
        if name.endswith('.mp3') and name[:-4] not in manifest.values():
            os.remove(os.path.join(outdir, name))
    with open(os.path.join(outdir, 'index.js'), 'w', encoding='utf-8') as f:
        f.write(f'window.HB_VOICE=window.HB_VOICE||{{}};window.HB_VOICE.{lang}=')
        json.dump(manifest, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    print(f'{lang}: {len(manifest)}/{len(texts)} clips -> audio/{lang}/')
    return len(manifest) == len(texts)


def main():
    js = "global.window={};require(process.argv[1]);const S=window.HB.WORDS.SAY;const calm=['choose','welcome','lose','back','jump'];" \
         "const out={};for(const l of Object.keys(S)){out[l]=Object.entries(S[l]).map(([k,t])=>[t,calm.includes(k)?'calm':'hype'])}console.log(JSON.stringify(out))"
    phrases = json.loads(subprocess.check_output(['node', '-e', js, os.path.join(GAME, 'words.js')]))
    langs = sys.argv[1:] or list(VOICES)
    ok = all(asyncio.run(record(lang, phrases[lang])) for lang in langs)
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
