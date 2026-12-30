"""Record the Memory Match voice with Microsoft Edge neural TTS (free, via edge-tts).

Arabic is always ar-SA-ZariyahNeural with slowed-down kids settings (18% slower, gentle pitch lift: clear consonants).
Every Arabic phrase is written with full harakat (pausal sukun on the last letter) so each word is read correctly.
English uses en-US-AnaNeural (a child voice).
Card names are read from ../cards.js, so a new card only needs its name there; then run this again.
Writes audio/<ar|en>/<key>.mp3 (trimmed, same loudness, small mono MP3) and removes clips no longer used.

Usage:  python make_voice.py
Needs:  pip install edge-tts miniaudio lameenc   (and node, to read cards.js)
"""
import array, asyncio, json, os, re, subprocess, sys

import edge_tts, lameenc, miniaudio

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 24000

VOICES = {
    'ar': dict(voice='ar-SA-ZariyahNeural', rate='-18%', pitch='+10Hz'),
    'en': dict(voice='en-US-AnaNeural', rate='-6%', pitch='+0Hz'),
}

# keep the keys in sync with say(...) in ../index.html
PHRASES = {
    'ar': {
        'title': 'لُعْبَةُ الذَّاكِرَةْ!',
        'look': 'هَيَّا نَتَذَكَّرْ!',
        'go': 'وَالْآنَ، اِبْحَثْ عَنِ الْأَزْوَاجْ!',
        'great1': 'رَائِعْ!', 'great2': 'مُمْتَازْ!', 'great3': 'عَمَلٌ جَمِيلْ!', 'great4': 'مُدْهِشْ!',
        'win': 'فَوْزٌ رَائِعْ!',
        'open': 'اِفْتَحِ الصُّنْدُوقْ!',
        'prize': 'جَائِزَةٌ جَدِيدَةْ!',
    },
    'en': {
        'title': 'Memory Match!',
        'look': "Let's remember!",
        'go': 'Now find the pairs!',
        'great1': 'Great!', 'great2': 'Super!', 'great3': 'Well done!', 'great4': 'Amazing!',
        'win': 'You did it!',
        'open': 'Open the chest!',
        'prize': 'A new prize!',
    },
}

ARABIC_LETTER = re.compile(r'[ء-ي]')
HARAKAH = re.compile(r'[ً-ْ]')


def card_names():
    js = "global.window={};require(process.argv[1]);console.log(JSON.stringify(window.MEMORY_THEMES))"
    themes = json.loads(subprocess.check_output(['node', '-e', js, os.path.join(HERE, '..', 'cards.js')]))
    for th in themes:
        PHRASES['ar']['th_' + th['id']] = th['name']['ar'] + '!'
        PHRASES['en']['th_' + th['id']] = th['name']['en'] + '!'
        for it in th['items']:
            PHRASES['ar'][it['id']] = it['name']['ar'] + '!'
            PHRASES['en'][it['id']] = it['name']['en'] + '!'


def check_harakat():
    """Every Arabic letter (except long vowels and alif/hamza seats) must carry a harakah."""
    bad = []
    for key, text in PHRASES['ar'].items():
        for word in re.findall(r'[ء-ْ]+', text):
            for i, ch in enumerate(word):
                if not ARABIC_LETTER.match(ch) or ch in 'اىآ':
                    continue
                nxt = word[i + 1] if i + 1 < len(word) else ''
                follows_vowel = i > 0 and HARAKAH.match(word[i - 1] or '') and ch in 'وي'
                is_al = word.startswith('ال') and i == 1  # the lam of "al" before a sun letter
                if not HARAKAH.match(nxt) and not follows_vowel and not is_al and not (ch == 'و' and i == 0):
                    bad.append(f'{key}: {word} (letter {i + 1})')
    if bad:
        sys.exit('Missing harakat:\n  ' + '\n  '.join(bad))


async def check_voices():
    names = {v['ShortName'] for v in await edge_tts.list_voices()}
    for lang, cfg in VOICES.items():
        if cfg['voice'] not in names:
            sys.exit(f"Voice {cfg['voice']} is not available - nothing recorded.")


def trim_and_encode(mp3_bytes):
    snd = miniaudio.decode(mp3_bytes, output_format=miniaudio.SampleFormat.SIGNED16, nchannels=1, sample_rate=SR)
    s = snd.samples
    thr = 500
    first = next((i for i in range(len(s)) if abs(s[i]) > thr), 0)
    last = next((i for i in range(len(s) - 1, -1, -1) if abs(s[i]) > thr), len(s) - 1)
    pad = int(SR * 0.03)
    seg = s[max(0, first - pad):min(len(s), last + pad)]
    fade = min(len(seg) // 4, int(SR * 0.012))  # tiny fades so clips join without clicks
    seg = array.array('h', seg)
    # same loudness for every clip (about -18 dBFS RMS), never clipping
    if len(seg):
        rms = (sum(v * v for v in seg) / len(seg)) ** 0.5 or 1
        peak = max(abs(v) for v in seg) or 1
        gain = min(4000 / rms, 31000 / peak)
        seg = array.array('h', (max(-32767, min(32767, int(v * gain))) for v in seg))
    for i in range(fade):
        f = i / fade
        seg[i] = int(seg[i] * f)
        seg[-1 - i] = int(seg[-1 - i] * f)
    enc = lameenc.Encoder()
    enc.set_bit_rate(64)  # clearer consonants on small speakers
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    return enc.encode(seg.tobytes()) + enc.flush()


async def record(lang, key, text, sem):
    async with sem:
        for attempt in range(4):
            try:
                buf = b''
                async for chunk in edge_tts.Communicate(text, **VOICES[lang]).stream():
                    if chunk['type'] == 'audio':
                        buf += chunk['data']
                if buf:
                    with open(os.path.join(HERE, '..', 'audio', lang, key + '.mp3'), 'wb') as f:
                        f.write(trim_and_encode(buf))
                    return True
            except Exception:  # network hiccup: retry
                await asyncio.sleep(1 + attempt * 2)
        print('FAILED', lang, key)
        return False


async def main():
    card_names()
    check_harakat()
    await check_voices()
    sem = asyncio.Semaphore(6)
    jobs = []
    for lang, phrases in PHRASES.items():
        outdir = os.path.join(HERE, '..', 'audio', lang)
        os.makedirs(outdir, exist_ok=True)
        for name in os.listdir(outdir):  # drop clips no longer used
            if name.endswith('.mp3') and name[:-4] not in phrases:
                os.remove(os.path.join(outdir, name))
        jobs += [record(lang, key, text, sem) for key, text in phrases.items()]
    done = await asyncio.gather(*jobs)
    print(f"{sum(done)}/{len(done)} clips ({VOICES['ar']['voice']} / {VOICES['en']['voice']}) -> audio/ar, audio/en")
    if not all(done):
        sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
