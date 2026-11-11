// Mengatur ulang kata sandi panitia tanpa menghapus data. Pakai: npm run reset-sandi
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db.js';
import { hashPassword, randomWords } from '../src/util.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const db = openDb(DATA);
const pw = process.argv[2] || randomWords();
const put = db.prepare('INSERT INTO pengaturan(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v');
put.run('admin_hash', JSON.stringify(hashPassword(pw)));
const ep = JSON.parse(db.prepare("SELECT v FROM pengaturan WHERE k = 'admin_epoch'").get()?.v || '1');
put.run('admin_epoch', JSON.stringify(ep + 1));
fs.writeFileSync(path.join(DATA, 'KATA-SANDI-PANITIA.txt'), `Kata sandi panel panitia Laga Nalar Lantara:\n\n    ${pw}\n\nGanti segera di menu Pengaturan setelah masuk.\n`);
console.log(`\n  Kata sandi panitia baru: ${pw}\n  Jalankan ulang server bila sedang menyala.\n`);
