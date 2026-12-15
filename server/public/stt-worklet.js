/* Голосовой ввод: звук микрофона → PCM 16 кГц, 16 бит, моно, кусками по 100 мс (так его ждёт Gemini Live).
   Браузер отдаёт звук со своей частотой (обычно 48 или 44,1 кГц): понижаем её здесь — усредняем отсчёты, попавшие
   в один выходной (простой фильтр от «звона» высоких частот), — и шлём куски в страницу. Заодно — громкость (для кнопки). */
class SttPcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.out = new Int16Array(1600); this.n = 0;
    this.acc = 0; this.cnt = 0; this.pos = 0; this.peak = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i];
      this.acc += v; this.cnt++;
      const a = v < 0 ? -v : v; if (a > this.peak) this.peak = a;
      if (++this.pos >= this.step) {
        this.pos -= this.step;
        const s = Math.max(-1, Math.min(1, this.acc / this.cnt));
        this.acc = 0; this.cnt = 0;
        this.out[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.n === this.out.length) {
          this.port.postMessage({ pcm: this.out.buffer, peak: this.peak }, [this.out.buffer]);
          this.out = new Int16Array(1600); this.n = 0; this.peak = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('stt-pcm', SttPcm);
