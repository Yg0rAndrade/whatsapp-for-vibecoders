// Gerador de ZIP mínimo (sem compressão / STORE), sem dependências.
(() => {
  const W = (window.WAV = window.WAV || {});

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  // Continua o CRC de onde parou, para ler arquivos grandes em pedaços.
  function crcStep(c, data) {
    for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
    return c;
  }
  const PIECE = 8 * 1024 * 1024;
  async function crcOf(data, onBytes) {
    const size = data.size ?? data.length;
    let c = 0xffffffff;
    for (let at = 0; at < size; at += PIECE) {
      const part = data instanceof Blob ? new Uint8Array(await data.slice(at, at + PIECE).arrayBuffer()) : data.subarray(at, at + PIECE);
      c = crcStep(c, part);
      onBytes(part.length);
      if (size > PIECE) await new Promise((r) => setTimeout(r)); // deixa a página respirar
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(d) {
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time, date };
  }

  const LIMIT = 0xffffffff; // o formato ZIP simples vai até 4 GB

  // files: [{ name: string, data: Uint8Array | Blob | string }]
  W.makeZip = async function makeZip(files, onProgress = () => {}) {
    const enc = new TextEncoder();
    const { time, date } = dosDateTime(new Date());
    const chunks = [];
    const central = [];
    let offset = 0;
    const total = files.reduce((s, f) => s + (f.data.size ?? f.data.length), 0);
    if (total > LIMIT * 0.98) throw new Error("Passou de 4 GB, o máximo de um .zip. Exporte um período menor ou desligue vídeos e arquivos.");
    let read = 0;
    const onBytes = (n) => { read += n; onProgress(read, total); };

    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const size = data.size ?? data.length;
      const crc = await crcOf(data, onBytes);

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // nomes em UTF-8
      local.setUint16(8, 0, true); // STORE
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, size, true);
      local.setUint32(22, size, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      chunks.push(new Uint8Array(local.buffer), name, data);

      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint16(10, 0, true);
      cd.setUint16(12, time, true);
      cd.setUint16(14, date, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, size, true);
      cd.setUint32(24, size, true);
      cd.setUint16(28, name.length, true);
      cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), name);

      offset += 30 + name.length + size;
    }

    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);

    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
  };
})();
