"""장독대 릴스2 "할머니의 부탁" 효과음 합성 (저작권 걱정 없는 직접 만든 소리).
python3 sfx.py OUT.wav  → 19.5초 44.1kHz 모노 WAV
시간은 reels2/reel2.html 의 render(t) 타이밍과 맞춰요.
"""
import sys, wave
import numpy as np

SR = 44100
DUR = 19.5
rng = np.random.default_rng(7)
out = np.zeros(int(SR * DUR))


def t_(d):
    return np.arange(int(SR * d)) / SR


def lowpass(x, k):
    k = max(1, int(k))
    return np.convolve(x, np.ones(k) / k, mode="same")


def add(at, x, gain=1.0):
    i = int(at * SR)
    j = min(len(out), i + len(x))
    if i < len(out):
        out[i:j] += x[: j - i] * gain


def env(n, attack=0.004, decay=0.1):
    t = np.arange(n) / SR
    a = np.clip(t / attack, 0, 1)
    return a * np.exp(-t / decay)


def thud(pitch=1.0):  # 책이 툭 떨어지는 소리
    t = t_(0.22)
    f = 95 * pitch * (1 - 0.35 * t / 0.22)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.002, 0.07)
    click = lowpass(rng.standard_normal(len(t)), 6) * env(len(t), 0.001, 0.015)
    return body * 0.9 + click * 0.5


def glide(f0, f1, d, vib=0.0):  # 미끄러지는 음 (갸우뚱 "뾰잉?")
    t = t_(d)
    f = f0 + (f1 - f0) * (t / d) ** 1.6 + vib * np.sin(2 * np.pi * 14 * t)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.01, d * 0.6)


def bell(f, d=1.2):  # 종소리 "띵"
    t = t_(d)
    x = (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.25)
         + 0.25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.12))
    return x * env(len(t), 0.002, d * 0.35)


def whoosh(d=0.32):  # 휙
    t = t_(d)
    n = rng.standard_normal(len(t))
    k = np.linspace(22, 4, len(t)).astype(int)
    shaped = np.array([0.0] * len(t))
    for s in range(0, len(t), 512):  # 구간별로 점점 밝아지는 노이즈
        seg = n[s:s + 512]
        shaped[s:s + len(seg)] = lowpass(seg, k[s])
    return shaped * np.sin(np.pi * t / d) ** 2 * 0.8


def pop(f0=900, f1=280, d=0.08):  # 뽁
    return glide(f0, f1, d) * 1.2


def tap():  # 화면을 콕
    t = t_(0.06)
    return (np.sin(2 * np.pi * 1900 * t) * env(len(t), 0.001, 0.012)
            + lowpass(rng.standard_normal(len(t)), 3) * env(len(t), 0.0005, 0.004) * 0.6)


def tick(f=1500):
    t = t_(0.03)
    return np.sin(2 * np.pi * f * t) * env(len(t), 0.001, 0.008)


def rattle(d=0.7):  # 장독 덜덜
    x = np.zeros(int(SR * d))
    for s in np.arange(0, d - 0.03, 0.045):
        t = t_(0.03)
        hit = lowpass(rng.standard_normal(len(t)), 2) * env(len(t), 0.0005, 0.006)
        hit += np.sin(2 * np.pi * (2400 + rng.uniform(-300, 300)) * t) * env(len(t), 0.001, 0.01) * 0.6
        i = int(s * SR)
        x[i:i + len(hit)] += hit * rng.uniform(0.5, 1.0)
    return x


def shatter():  # 쨍그랑!
    d = 1.3
    x = np.zeros(int(SR * d))
    t = t_(d)
    crack = rng.standard_normal(len(t))
    crack = crack - lowpass(crack, 8)  # 높은 소리만
    x += crack * env(len(t), 0.001, 0.05) * 1.4
    x += np.sin(2 * np.pi * 70 * t) * env(len(t), 0.002, 0.09) * 0.9  # 쿵
    for _ in range(46):  # 파편 조각들
        at = rng.uniform(0.02, 0.9) ** 1.6
        f = rng.uniform(2600, 7200)
        tt = t_(0.12)
        g = np.sin(2 * np.pi * f * tt) * env(len(tt), 0.0005, rng.uniform(0.015, 0.05)) * rng.uniform(0.15, 0.5)
        i = int(at * SR)
        x[i:i + len(g)] += g[: len(x) - i]
    return x


def tada():  # 마무리 딩딩딩
    x = np.zeros(int(SR * 1.8))
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        b = bell(f, 1.3)
        i = int(k * 0.11 * SR)
        x[i:i + len(b)] += b[: len(x) - i] * (0.6 if k < 3 else 0.8)
    return x


# ── 배치 (reel2.html 타이밍, 첫 장면 뒤로는 +1.5초) ─────────
S = 1.5
# 1) 할머니 등장 뽁 + "같이 꺼내 보자!" + 책도! 웹툰도! 영화, 드라마도! 뽁뽁뽁
add(0.25, pop(500, 1000, 0.1), 0.35)
add(0.85, bell(1046.5, 0.8), 0.14)
for k, at in enumerate((1.9, 2.5, 3.1)):
    add(at, pop(520 + k * 120, 1100 + k * 150, 0.09), 0.4)
# 장면 전환 휙
for at in (2.95, 5.95, 8.95, 11.95, 14.95):
    add(at + S, whoosh(0.32), 0.3)
# 2) 민음사 항아리 콕 → 미리보기, 톡톡톡
add(4.27 + S, tap(), 0.5)
add(4.33 + S, bell(1046.5, 0.8), 0.16)
for i in range(8):
    add(4.7 + S + i * 0.07, tick(1400 + i * 60), 0.2)
# 3) 웹툰 검색: 타자 + 띵
for i in range(5):
    add(6.5 + S + i * 0.09, tick(1800), 0.18)
add(7.1 + S, bell(1318.5, 0.9), 0.18)
# 4) 흑백 → 컬러 콕, 다크 모드 전환
add(10.08 + S, tap(), 0.55)
add(10.15 + S, bell(880, 0.9), 0.2)
add(10.3 + S, bell(1318.5, 0.9), 0.14)
add(11.1 + S, glide(900, 380, 0.3), 0.18)
# 5) 앱 아이콘 뿅
add(12.9 + S, pop(450, 1200, 0.12), 0.4)
add(13.0 + S, bell(1568, 1.0), 0.18)
# 6) 마무리 딩딩딩 + DM 버튼 뽁
add(15.2 + S, pop(500, 1000, 0.1), 0.3)
add(16.4 + S, pop(600, 1300, 0.09), 0.35)
add(16.5 + S, tada(), 0.3)

# 정리: 클리핑 방지, 끝 살짝 페이드
out = out / np.max(np.abs(out))
out = np.tanh(out * 2.6) / np.tanh(2.6)  # 작은 소리를 살리는 부드러운 압축
out = out / np.max(np.abs(out)) * 0.85
fade = int(SR * 0.6)
out[-fade:] *= np.linspace(1, 0, fade)

pcm = (out * 32767).astype(np.int16)
with wave.open(sys.argv[1] if len(sys.argv) > 1 else "sfx.wav", "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("ok", len(pcm) / SR, "s")
