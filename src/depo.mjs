// Botun belleği tek bir JSON dosyası. Yazarken önce geçici dosyaya yazılır, sonra yerine konur;
// elektrik kesilse bile dosya yarım kalmaz.
import fs from 'node:fs';
import path from 'node:path';

const bos = () => ({ kisiler: {}, islenen: [], islemler: [] });

export function dosyaDeposu(yol) {
  return {
    oku() {
      if (!fs.existsSync(yol)) return bos();
      try {
        return { ...bos(), ...JSON.parse(fs.readFileSync(yol, 'utf8')) };
      } catch {
        fs.renameSync(yol, `${yol}.bozuk-${Date.now()}`);
        return bos();
      }
    },
    kaydet(durum) {
      fs.mkdirSync(path.dirname(yol), { recursive: true });
      const gecici = `${yol}.tmp`;
      fs.writeFileSync(gecici, JSON.stringify(durum), { mode: 0o600 });
      fs.renameSync(gecici, yol);
    },
  };
}

export function bellekDeposu(baslangic = bos()) {
  let durum = structuredClone(baslangic);
  return {
    oku: () => durum,
    kaydet: d => { durum = d; },
  };
}
