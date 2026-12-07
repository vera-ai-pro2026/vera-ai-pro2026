import { getHistoricalRates } from "dukascopy-node";
import fs from "node:fs/promises";
import path from "node:path";

const frames = [
  { key: "1m", timeframe: "m1", days: 7 },
  { key: "5m", timeframe: "m5", days: 30 },
  { key: "15m", timeframe: "m15", days: 90 },
  { key: "30m", timeframe: "m30", days: 180 },
  { key: "1h", timeframe: "h1", days: 730 }
];

const outDir = path.resolve("data/xauusd");
await fs.mkdir(outDir, { recursive: true });

function asMillis(value) {
  if (value instanceof Date) return value.getTime();
  const n = Number(value);
  if (Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
  const parsed = Date.parse(value);
  if (Number.isFinite(parsed)) return parsed;
  throw new Error(`Timestamp tidak valid: ${value}`);
}

for (const frame of frames) {
  const to = new Date();
  const from = new Date(to.getTime() - frame.days * 86400 * 1000);
  console.log(`Mengambil XAUUSD ${frame.key} dari ${from.toISOString()} sampai ${to.toISOString()}`);

  const rates = await getHistoricalRates({
    instrument: "xauusd",
    dates: { from, to },
    timeframe: frame.timeframe,
    priceType: "bid",
    volumes: false
  });

  const candles = (rates || [])
    .map((c) => ({
      time: asMillis(c.timestamp ?? c.date),
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close)
    }))
    .filter((c) => [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite))
    .sort((a, b) => a.time - b.time);

  if (candles.length < 30) {
    throw new Error(`Data XAUUSD ${frame.key} tidak cukup (${candles.length} candle). File lama dipertahankan.`);
  }

  const payload = {
    symbol: "XAUUSD",
    source: "Dukascopy",
    priceType: "bid",
    timeframe: frame.key,
    updatedAt: new Date().toISOString(),
    candles
  };
  const target = path.join(outDir, `${frame.key}.json`);
  const temp = `${target}.tmp`;
  await fs.writeFile(temp, JSON.stringify(payload), "utf8");
  await fs.rename(temp, target);
  console.log(`Tersimpan ${target}: ${candles.length} candle`);
}
